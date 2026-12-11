const STRING_LITERAL = /"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g;
const CURRENCY_LITERAL =
  /(?:[$€£¥]\s?\d)|(?:\brp\.?\s?\d)|(\d+(?:[.,]\d+)?\s?(?:juta|jt|ribu|rb|usd|dollars?)\b)|(?:\d+\s*%)/i;
const TWO_DIGIT_RUN = /\d{2,}/;
const ENTITY_ID = /^[bso]\d+$/;
const NEXT_CHIPS_CALL = /NextQuestionChips\s*\(\s*\[([\s\S]*?)\]\s*\)/g;

/** Strip Gateway envelope markers and fenced code wrappers before scanning. */
export function stripOpenUIEnvelope(raw: string): string {
  const withoutMarkers = raw
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("]]>openui:"))
    .join("\n")
    .trim();

  const fenceMatch = withoutMarkers.match(/```(?:openui-lang|openui)?\s*\n([\s\S]*?)```/i);
  return fenceMatch ? fenceMatch[1].trim() : withoutMarkers;
}

/**
 * The model may not emit money, totals or any numeric copy.
 * Component props are enums/booleans/id arrays, so every quoted string is
 * checked: currency patterns, percentages, and any 2+ digit run inside quotes
 * are rejected. Strict entity IDs like "b1", "b10", "s2" stay legal.
 * Inside NextQuestionChips, ANY digit is rejected (Rule 9).
 */
export function findNumericCopy(lang: string): string[] {
  const clean = stripOpenUIEnvelope(lang);
  const hits: string[] = [];

  for (const m of clean.matchAll(STRING_LITERAL)) {
    const value = m[1] ?? m[2] ?? "";
    if (ENTITY_ID.test(value)) continue;
    if (CURRENCY_LITERAL.test(value) || TWO_DIGIT_RUN.test(value)) {
      hits.push(value);
    }
  }

  for (const chipCall of clean.matchAll(NEXT_CHIPS_CALL)) {
    const inside = chipCall[1] ?? "";
    for (const m of inside.matchAll(STRING_LITERAL)) {
      const chip = m[1] ?? m[2] ?? "";
      if (/\d/.test(chip) && !hits.includes(chip)) {
        hits.push(chip);
      }
    }
  }

  return hits;
}
