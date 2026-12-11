import type { ParseResult } from "@openuidev/lang-core";
import { findNumericCopy } from "./openuiGuards.ts";

export interface ComposeSummary {
  currency: "USD" | "IDR";
  daysUntilPayday: number;
  status: "SAFE" | "TIGHT" | "OVER_LIMIT";
  presetId: string;
  hasPurchase: boolean;
  hasDelay: boolean;
  bills: { id: string; name: string; essential: boolean }[];
  subscriptions: { id: string; name: string; lastUsedNote?: string }[];
}

interface ElementNode {
  type: "element";
  typeName: string;
  props: Record<string, unknown>;
}

const LAYOUT_COMPONENTS = new Set(["Stack", "Columns"]);

function isElementNode(v: unknown): v is ElementNode {
  return (
    typeof v === "object" &&
    v !== null &&
    (v as { type?: unknown }).type === "element" &&
    typeof (v as { typeName?: unknown }).typeName === "string"
  );
}

function collectElements(node: unknown, out: ElementNode[]) {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) collectElements(item, out);
    return;
  }
  if (isElementNode(node)) {
    out.push(node);
    for (const val of Object.values(node.props ?? {})) {
      collectElements(val, out);
    }
  }
}

export interface AstValidationResult {
  ok: boolean;
  errors: string[];
  contentBlocks: ElementNode[];
  fingerprint: string;
}

export function validateCompositionAst(
  parsed: ParseResult,
  rawLang: string,
  summary: ComposeSummary
): AstValidationResult {
  const errors: string[] = [];

  if (!parsed.root || !isElementNode(parsed.root)) {
    errors.push("Missing or invalid root element.");
  } else if (parsed.root.typeName !== "Stack") {
    errors.push(`Root component must be Stack, got ${parsed.root.typeName}.`);
  }

  if (parsed.meta.incomplete) {
    errors.push("Program is incomplete.");
  }
  if (parsed.meta.errors.length > 0) {
    for (const e of parsed.meta.errors) {
      errors.push(`Parse error (${e.code}): ${e.message}`);
    }
  }
  if (parsed.meta.unresolved.length > 0) {
    errors.push(`Unresolved references: ${parsed.meta.unresolved.join(", ")}`);
  }
  if (parsed.meta.orphaned.length > 0) {
    errors.push(`Orphaned statements: ${parsed.meta.orphaned.join(", ")}`);
  }

  const numericHits = findNumericCopy(rawLang);
  if (numericHits.length > 0) {
    errors.push(`Numeric or currency copy forbidden: ${numericHits.join(", ")}`);
  }

  const allNodes: ElementNode[] = [];
  if (parsed.root) collectElements(parsed.root, allNodes);

  const contentBlocks = allNodes.filter((n) => !LAYOUT_COMPONENTS.has(n.typeName));
  if (contentBlocks.length === 0) {
    errors.push("Composition must contain at least 1 content block.");
  }
  if (contentBlocks.length > 5) {
    errors.push(`Too many content blocks: ${contentBlocks.length} (max 5).`);
  }

  const seen = new Set<string>();
  const validBillIds = new Set(summary.bills.map((b) => b.id));
  const validSubIds = new Set(summary.subscriptions.map((s) => s.id));

  for (const block of contentBlocks) {
    if (seen.has(block.typeName)) {
      errors.push(`Duplicate component not allowed: ${block.typeName}.`);
    }
    seen.add(block.typeName);

    if (block.typeName === "CashflowReliefBar" && summary.status === "SAFE") {
      errors.push("CashflowReliefBar is forbidden when status is SAFE.");
    }

    if (block.typeName === "BillActionList" && Array.isArray(block.props.highlightIds)) {
      for (const id of block.props.highlightIds) {
        if (typeof id !== "string" || !validBillIds.has(id)) {
          errors.push(`Invalid bill highlightId: ${String(id)}.`);
        }
      }
    }

    if (
      block.typeName === "SubscriptionCutDeck" &&
      Array.isArray(block.props.highlightIds)
    ) {
      for (const id of block.props.highlightIds) {
        if (typeof id !== "string" || !validSubIds.has(id)) {
          errors.push(`Invalid subscription highlightId: ${String(id)}.`);
        }
      }
    }
  }

  const fingerprint = contentBlocks
    .map((b) => {
      const entries = Object.entries(b.props ?? {})
        .filter(([k, v]) => v !== undefined && k !== "chips")
        .sort(([a], [c]) => a.localeCompare(c))
        .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
        .join(",");
      return `${b.typeName}(${entries})`;
    })
    .sort()
    .join(";");

  return {
    ok: errors.length === 0,
    errors,
    contentBlocks,
    fingerprint,
  };
}
