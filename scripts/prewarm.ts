import fs from "node:fs";
import path from "node:path";
import { computeHeadroom, localToday } from "../src/lib/headroomEngine.ts";
import { parsePaydayShift, parsePurchase } from "../src/lib/parseIntent.ts";
import { buildPreset } from "../src/lib/presets.ts";
import { LIB_VERSION } from "../src/lib/openuiSchemas.ts";

const BASE_URL = process.env.HEADROOM_URL || "http://127.0.0.1:3000";

const DEMO_INTENTS = [
  "Can I safely buy $280 headphones?",
  "Payday is 3 days late. Can I still buy $280 headphones, and which bills can move?",
  "Which subscriptions am I wasting?",
];

function normalizeIntent(intent: string): string {
  return intent.trim().replace(/\s+/g, " ").toLowerCase();
}

async function main() {
  const today = localToday();
  const seed: Record<string, { response: string; signature: string }> = {};

  for (const intent of DEMO_INTENTS) {
    const base = buildPreset("tight_usd", today);
    const purchase = parsePurchase(intent, base.currency);
    const shift = parsePaydayShift(intent);
    const state = { ...base, activePurchase: purchase };
    const h = computeHeadroom(state, today, shift);

    const res = await fetch(`${BASE_URL}/api/compose`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-headroom-eval": "local-eval",
      },
      body: JSON.stringify({
        intent,
        requestId: `prewarm_${Date.now()}`,
        summary: {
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
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`Prewarm failed for "${intent}": HTTP ${res.status}`);
    }

    const text = await res.text();
    let lang = "";
    let sig = [
      LIB_VERSION,
      state.currency,
      state.presetId,
      h.status,
      purchase ? "purchase" : "none",
    ].join("|");

    for (const block of text.split("\n\n")) {
      let type = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) type = line.slice(6).trim();
        if (line.startsWith("data:")) data += line.slice(5).trim();
      }
      if (!data) continue;
      const parsed = JSON.parse(data);
      if (type === "done" && parsed.ok) {
        lang = parsed.lang;
        sig = parsed.signature || sig;
      }
    }

    if (!lang) {
      throw new Error(`Prewarm got empty composition for "${intent}"`);
    }

    const key = `${normalizeIntent(intent)}::${sig}`;
    seed[key] = { response: lang, signature: sig };
    console.log(`Prewarmed: "${intent}" -> ${key}`);
  }

  const outPath = path.resolve(process.cwd(), "public/prewarm-seed.json");
  fs.writeFileSync(outPath, JSON.stringify(seed, null, 2) + "\n", "utf8");
  console.log(`Wrote ${outPath} (${Object.keys(seed).length} entries)`);
}

main().catch((err) => {
  console.error("Prewarm failed:", err);
  process.exit(1);
});
