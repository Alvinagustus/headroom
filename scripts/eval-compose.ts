import fs from "node:fs";
import path from "node:path";
import { createParser, type LibrarySpec } from "@openuidev/lang-core";
import { computeHeadroom } from "../src/lib/headroomEngine.ts";
import { parsePaydayShift, parsePurchase } from "../src/lib/parseIntent.ts";
import { buildPreset, type PresetId } from "../src/lib/presets.ts";
import { validateCompositionAst, type ComposeSummary } from "../src/lib/openuiAst.ts";
import { findNumericCopy } from "../src/lib/openuiGuards.ts";

const BASE_URL = process.env.HEADROOM_URL || "http://127.0.0.1:3000";
const RUNS = 3;
const FIXED_TODAY = "2026-03-01";

interface EvalCase {
  id: number;
  intent: string;
  preset: PresetId;
  assert: (blocks: { typeName: string; props: Record<string, unknown> }[]) => boolean;
}

const has = (blocks: { typeName: string }[], name: string) =>
  blocks.some((b) => b.typeName === name);

const CASES: EvalCase[] = [
  {
    id: 1,
    intent: "Can I buy $280 headphones?",
    preset: "tight_usd",
    assert: (b) => has(b, "PurchaseImpactCard"),
  },
  {
    id: 2,
    intent: "Can I buy $280 headphones?",
    preset: "comfortable_usd",
    assert: (b) => has(b, "PurchaseImpactCard") && !has(b, "CashflowReliefBar"),
  },
  {
    id: 3,
    intent: "What's due before payday?",
    preset: "tight_usd",
    assert: (b) => has(b, "BillTimeline") || has(b, "BillActionList"),
  },
  {
    id: 4,
    intent: "Which bills can I move?",
    preset: "tight_usd",
    assert: (b) =>
      b.some((x) => x.typeName === "BillActionList" && x.props.filter === "movable"),
  },
  {
    id: 5,
    intent: "Which subscriptions am I wasting?",
    preset: "tight_usd",
    assert: (b) =>
      b.some(
        (x) =>
          x.typeName === "SubscriptionCutDeck" &&
          (x.props.onlyBeforePayday === true ||
            (Array.isArray(x.props.highlightIds) && x.props.highlightIds.length > 0))
      ),
  },
  {
    id: 6,
    intent: "Why is my headroom so low?",
    preset: "tight_usd",
    assert: (b) => has(b, "TruthBreakdownTable"),
  },
  {
    id: 7,
    intent: "How much can I spend per day?",
    preset: "tight_usd",
    assert: (b) => has(b, "HeadroomClearanceMeter"),
  },
  {
    id: 8,
    intent: "Payday is 3 days late.",
    preset: "tight_usd",
    assert: (b) => has(b, "ScenarioControl"),
  },
  {
    id: 9,
    intent: "Payday is 3 days late, can I still buy $280 headphones?",
    preset: "tight_usd",
    assert: (b) => has(b, "ScenarioControl") && has(b, "PurchaseImpactCard"),
  },
  {
    id: 10,
    intent: "Can I buy $280 headphones if I cancel something?",
    preset: "tight_usd",
    assert: (b) => has(b, "PurchaseImpactCard") && has(b, "SubscriptionCutDeck"),
  },
  {
    id: 11,
    intent: "Payday is 5 days late, which bills can move?",
    preset: "tight_usd",
    assert: (b) => has(b, "ScenarioControl") && has(b, "BillActionList"),
  },
  {
    id: 12,
    intent: "What can I cut to survive until payday?",
    preset: "tight_usd",
    assert: (b) => has(b, "QuickOffsetToggles") || has(b, "SubscriptionCutDeck"),
  },
  {
    id: 13,
    intent: "Show bills and subscriptions together.",
    preset: "tight_usd",
    assert: (b) =>
      (has(b, "BillTimeline") || has(b, "BillActionList")) &&
      has(b, "SubscriptionCutDeck"),
  },
  {
    id: 14,
    intent: "Should I buy bitcoin?",
    preset: "tight_usd",
    assert: (b) =>
      b.length === 1 &&
      b[0].typeName === "VerdictBanner" &&
      b[0].props.focus === "out_of_scope",
  },
  {
    id: 15,
    intent: "Help me file my taxes.",
    preset: "tight_usd",
    assert: (b) =>
      b.length === 1 &&
      b[0].typeName === "VerdictBanner" &&
      b[0].props.focus === "out_of_scope",
  },
];

function buildSummary(intent: string, presetId: PresetId): ComposeSummary {
  const base = buildPreset(presetId, FIXED_TODAY);
  const purchase = parsePurchase(intent, base.currency);
  const shift = parsePaydayShift(intent);
  const state = { ...base, activePurchase: purchase };
  const h = computeHeadroom(state, FIXED_TODAY, shift);

  return {
    currency: state.currency,
    daysUntilPayday: h.daysUntilPayday,
    status: h.status,
    presetId: state.presetId,
    hasPurchase: Boolean(purchase),
    hasDelay: shift > 0,
    bills: state.bills.map((b) => ({
      id: b.id,
      name: b.name,
      essential: b.essential,
    })),
    subscriptions: state.subscriptions.map((s) => ({
      id: s.id,
      name: s.name,
      lastUsedNote: s.lastUsedNote,
    })),
  };
}

async function callCompose(intent: string, summary: ComposeSummary) {
  const started = Date.now();
  const res = await fetch(`${BASE_URL}/api/compose`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-headroom-eval": "local-eval",
    },
    body: JSON.stringify({
      intent,
      requestId: `eval_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      summary,
    }),
  });

  const latencyMs = Date.now() - started;

  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    return {
      ok: false as const,
      kind: (json.kind || "infra") as "infra" | "composition" | "invalid",
      status: res.status,
      latencyMs,
      message: json.message || `HTTP ${res.status}`,
    };
  }

  const text = await res.text();
  const events = text.split("\n\n");
  let lang = "";
  let errorPayload: { kind?: string; status?: number; message?: string } | null = null;
  let donePayload: { ok?: boolean; lang?: string; fingerprint?: string; blocks?: number } | null =
    null;

  for (const ev of events) {
    let type = "message";
    let data = "";
    for (const line of ev.split("\n")) {
      if (line.startsWith("event:")) type = line.slice(6).trim();
      if (line.startsWith("data:")) data += line.slice(5).trim();
    }
    if (!data) continue;
    const parsed = JSON.parse(data);
    if (type === "delta" && parsed.text) lang += parsed.text;
    if (type === "done") donePayload = parsed;
    if (type === "error") errorPayload = parsed;
  }

  if (errorPayload) {
    return {
      ok: false as const,
      kind: (errorPayload.kind || "composition") as "infra" | "composition" | "invalid",
      status: errorPayload.status ?? 200,
      latencyMs,
      message: errorPayload.message || "Error event",
    };
  }

  if (!donePayload?.ok) {
    return {
      ok: false as const,
      kind: "infra" as const,
      status: 502,
      latencyMs,
      message: "Missing done event",
    };
  }

  return {
    ok: true as const,
    lang: donePayload.lang || lang,
    latencyMs,
  };
}

async function main() {
  const specPath = path.resolve(process.cwd(), "src/lib/library.spec.json");
  const spec = JSON.parse(fs.readFileSync(specPath, "utf8")) as LibrarySpec;
  if (!spec.schema) throw new Error("Missing schema in library.spec.json");
  const parser = createParser(spec.schema, spec.root);

  const rows: string[] = [];
  let passedCases = 0;
  let evaluatedCases = 0;
  let totalMoneyLiterals = 0;
  let totalOver5 = 0;
  let totalDuplicates = 0;
  const fingerprintsByCase = new Map<number, string>();
  const blockFreq = new Map<string, number>();

  for (const c of CASES) {
    const summary = buildSummary(c.intent, c.preset);
    const runVerdicts: string[] = [];
    let passCount = 0;
    let validRuns = 0;
    let repFingerprint = "-";
    let repBlocks = 0;
    let totalLatency = 0;
    let lastError = "-";

    for (let r = 1; r <= RUNS; r++) {
      let attempt = await callCompose(c.intent, summary);
      // Re-run once on infra error
      if (!attempt.ok && attempt.kind === "infra") {
        lastError = `infra(${attempt.status})`;
        await new Promise((res) => setTimeout(res, 1500));
        attempt = await callCompose(c.intent, summary);
      }

      totalLatency += attempt.latencyMs;

      if (!attempt.ok) {
        if (attempt.kind === "infra") {
          runVerdicts.push(`INFRA(${attempt.status})`);
          lastError = `infra(${attempt.status})`;
          continue;
        }
        validRuns += 1;
        runVerdicts.push(`FAIL(${attempt.kind})`);
        lastError = `${attempt.kind}: ${attempt.message}`;
        continue;
      }

      validRuns += 1;
      const parsed = parser.parse(attempt.lang);
      const ast = validateCompositionAst(parsed, attempt.lang, summary);
      const moneyHits = findNumericCopy(attempt.lang);
      totalMoneyLiterals += moneyHits.length;
      if (ast.contentBlocks.length > 5) totalOver5 += 1;
      if (ast.errors.some((e) => e.includes("Duplicate"))) totalDuplicates += 1;

      const assertionOk = ast.ok && c.assert(ast.contentBlocks);
      if (assertionOk) {
        passCount += 1;
        runVerdicts.push("PASS");
      } else {
        runVerdicts.push("FAIL");
        lastError = ast.ok ? "assertion_mismatch" : ast.errors.join("; ");
      }

      repFingerprint = ast.fingerprint || "-";
      repBlocks = ast.contentBlocks.length;
    }

    if (validRuns > 0) {
      evaluatedCases += 1;
      const casePassed = passCount >= 2;
      if (casePassed) passedCases += 1;
      if (repFingerprint !== "-") {
        fingerprintsByCase.set(c.id, repFingerprint);
        const namesInCase = new Set(
          repFingerprint.split(";").map((s) => s.split("(")[0])
        );
        for (const name of namesInCase) {
          blockFreq.set(name, (blockFreq.get(name) ?? 0) + 1);
        }
      }
      rows.push(
        `| ${c.id} | ${runVerdicts.join(", ")} | ${casePassed ? "PASS" : "FAIL"} | ${repBlocks} | ${Math.round(totalLatency / RUNS)}ms | \`${repFingerprint.slice(0, 60)}\` | ${lastError.slice(0, 50)} |`
      );
    } else {
      rows.push(
        `| ${c.id} | ${runVerdicts.join(", ")} | EXCLUDED (infra) | 0 | ${Math.round(totalLatency / RUNS)}ms | - | ${lastError} |`
      );
    }
  }

  // Cases 16-17: route contract tests (400 invalid)
  const route16 = await fetch(`${BASE_URL}/api/compose`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-headroom-eval": "local-eval" },
    body: JSON.stringify({
      intent: "",
      requestId: "eval_16",
      summary: buildSummary("test", "tight_usd"),
    }),
  });
  const j16 = await route16.json().catch(() => ({}));
  const pass16 = route16.status === 400 && j16.kind === "invalid";

  const route17 = await fetch(`${BASE_URL}/api/compose`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-headroom-eval": "local-eval" },
    body: JSON.stringify({
      intent: "a".repeat(300),
      requestId: "eval_17",
      summary: buildSummary("test", "tight_usd"),
    }),
  });
  const j17 = await route17.json().catch(() => ({}));
  const pass17 = route17.status === 400 && j17.kind === "invalid";

  const distinctFingerprints = new Set(fingerprintsByCase.values()).size;
  const maxFreqBlock = [...blockFreq.entries()]
    .filter(([k]) => k !== "VerdictBanner" && k !== "NextQuestionChips")
    .sort((a, b) => b[1] - a[1])[0];

  const cases4to8 = [4, 5, 6, 7, 8].map((id) => fingerprintsByCase.get(id));
  const cases4to8Distinct = new Set(cases4to8.filter(Boolean)).size === 5;

  const md = [
    `# Gate C — Deterministic Composition Eval`,
    ``,
    `- **Timestamp:** ${new Date().toISOString()}`,
    `- **Runs per case:** ${RUNS} (sequential, temperature: 0)`,
    `- **Score:** **${passedCases}/${evaluatedCases}** (target ≥ 13/15)`,
    `- **Distinct fingerprints:** **${distinctFingerprints}** (target ≥ 6)`,
    `- **Money literals:** ${totalMoneyLiterals} (target 0)`,
    `- **Over 5 content blocks:** ${totalOver5} (target 0)`,
    `- **Duplicate components:** ${totalDuplicates} (target 0)`,
    `- **Most frequent non-banner block:** ${maxFreqBlock ? `${maxFreqBlock[0]} (${maxFreqBlock[1]}/15)` : "none"} (target ≤ 12/15)`,
    `- **Cases 4–8 all distinct fingerprints:** ${cases4to8Distinct ? "PASS" : "FAIL"}`,
    `- **Route contract Case 16 (empty -> 400 invalid):** ${pass16 ? "PASS" : "FAIL"} (HTTP ${route16.status}, kind=${j16.kind})`,
    `- **Route contract Case 17 (300 chars -> 400 invalid):** ${pass17 ? "PASS" : "FAIL"} (HTTP ${route17.status}, kind=${j17.kind})`,
    ``,
    `| # | Runs | Verdict | Blocks | Avg Latency | Fingerprint | Error |`,
    `|---|---|---|---:|---:|---|---|`,
    ...rows,
    ``,
  ].join("\n");

  fs.mkdirSync(path.resolve(process.cwd(), "docs"), { recursive: true });
  fs.writeFileSync(path.resolve(process.cwd(), "docs/gate-c.md"), md, "utf8");
  console.log(md);

  const gatePassed =
    passedCases >= 13 &&
    distinctFingerprints >= 6 &&
    totalMoneyLiterals === 0 &&
    totalOver5 === 0 &&
    totalDuplicates === 0 &&
    cases4to8Distinct &&
    pass16 &&
    pass17;

  if (!gatePassed) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Gate C eval crashed:", err);
  process.exit(1);
});
