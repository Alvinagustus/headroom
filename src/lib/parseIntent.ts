import type { CurrencyCode } from "./headroomEngine.ts";

export interface ParsedPurchase {
  label: string;
  amount: number;
}

export const MAX_AMOUNT: Record<CurrencyCode, number> = {
  USD: 1_000_000,
  IDR: 1_000_000_000,
};

const STOP_WORDS = new Set([
  "before", "payday", "now", "today", "this", "week", "if", "i", "cancel",
  "something", "and", "or", "with", "for", "a", "an", "the", "to", "in", "of",
  "my", "me", "new", "used", "worth", "costing", "priced", "around", "about",
  "usd", "idr", "rp", "harga", "seharga", "senilai", "sebesar",
  "sebelum", "gajian", "hari", "ini", "minggu",
  "buat", "untuk", "yang", "saya", "aku", "dong", "ya", "di", "ke", "dari",
]);

const VERBS = new Set([
  "buy", "purchase", "get", "order", "afford", "should", "can", "could",
  "beli", "pesan", "ambil", "mau", "ingin", "butuh", "perlu", "boleh", "kah",
]);

const MAX_LABEL_CHARS = 28;

const titleCase = (raw: string) =>
  raw
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

function wordsAfter(intent: string, endIndex: number): string[] {
  return intent
    .slice(endIndex)
    .replace(/^[\s,.:;-]+/, "")
    .split(/[\s,?.!]+/)
    .filter(Boolean);
}

function wordsBefore(intent: string, startIndex: number): string[] {
  return intent
    .slice(0, startIndex)
    .replace(/[\s,.:;-]+$/, "")
    .split(/[\s,?.!]+/)
    .filter(Boolean);
}

/**
 * Label = the 1-2 content words adjacent to the amount.
 * Post-amount wins (English), pre-amount is the fallback (Indonesian / "X for $Y").
 */
function extractLabel(
  intent: string,
  matchStart: number,
  matchEnd: number
): string {
  const after = wordsAfter(intent, matchEnd).filter(
    (w) => !STOP_WORDS.has(w.toLowerCase()) && !VERBS.has(w.toLowerCase())
  );
  const before = wordsBefore(intent, matchStart).filter(
    (w) => !STOP_WORDS.has(w.toLowerCase()) && !VERBS.has(w.toLowerCase())
  );
  const picked = after.length > 0 ? after.slice(0, 2) : before.slice(-2);
  const label = titleCase(picked.join(" ")).slice(0, MAX_LABEL_CHARS).trim();
  return label.length > 0 ? label : "Purchase";
}

const clampAmount = (amount: number, currency: CurrencyCode) =>
  amount > 0 && amount <= MAX_AMOUNT[currency] ? amount : undefined;

export function parsePurchase(
  intent: string,
  currency: CurrencyCode
): ParsedPurchase | undefined {
  const text = intent.toLowerCase();

  const build = (amount: number | undefined, start: number, end: number) => {
    const safe = amount === undefined ? undefined : clampAmount(amount, currency);
    return safe === undefined
      ? undefined
      : { label: extractLabel(intent, start, end), amount: safe };
  };

  if (currency === "USD") {
    const m =
      text.match(/\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?/) ??
      text.match(
        /(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s?(?:dollars?|usd|bucks)\b/
      );
    if (!m || m.index === undefined) return undefined;
    return build(
      Number(m[1].replace(/,/g, "") + (m[2] ?? "")),
      m.index,
      m.index + m[0].length
    );
  }

  const unit = text.match(/(\d+(?:[.,]\d+)?)\s?(juta|jt|ribu|rb)\b/);
  if (unit && unit.index !== undefined) {
    const scale = unit[2].startsWith("j") ? 1_000_000 : 1_000;
    return build(
      Math.round(Number(unit[1].replace(",", ".")) * scale),
      unit.index,
      unit.index + unit[0].length
    );
  }

  const rp = text.match(/rp\.?\s?(\d{1,3}(?:\.\d{3})+|\d+)/);
  if (rp && rp.index !== undefined) {
    return build(
      Number(rp[1].replace(/\./g, "")),
      rp.index,
      rp.index + rp[0].length
    );
  }

  return undefined;
}

export function parsePaydayShift(intent: string): number {
  const text = intent.toLowerCase();
  if (!/payday|salary|paycheck|gajian|gaji/.test(text)) return 0;
  const m =
    text.match(
      /(\d{1,2})\s*(?:days?|hari)\s*(?:late|later|lambat|terlambat|mundur)/
    ) ??
    text.match(
      /(?:late|delayed|delay|pushed\s+back|telat|mundur|diundur|terlambat)\s*(?:by\s*)?(\d{1,2})\s*(?:days?|hari)/
    ) ??
    text.match(/(?:payday|gaji(?:an)?)\s*\+\s*(\d{1,2})/);
  if (!m) return 0;
  const n = Number(m[1]);
  return Number.isFinite(n) ? Math.min(14, Math.max(0, n)) : 0;
}
