import { z } from "zod/v4";
import type { PromptOptions } from "@openuidev/lang-core";

export const LIB_VERSION = "lib-3-0";

export const VerdictFocusSchema = z.enum([
  "purchase",
  "bills",
  "subscriptions",
  "scenario",
  "overview",
  "out_of_scope",
]);

export const BillFilterSchema = z.enum(["all", "before_payday", "movable"]);

export const VerdictBannerPropsSchema = z.object({
  focus: VerdictFocusSchema.describe(
    "Topic focus of the user's question: 'purchase' for buying something, 'bills' for due/movable bills, 'subscriptions' for recurring subs, 'scenario' for payday delay, 'overview' for general headroom/daily spend, 'out_of_scope' for non-budget questions like crypto/taxes/weather."
  ),
});

export const HeadroomClearanceMeterPropsSchema = z.object({
  compact: z
    .boolean()
    .optional()
    .describe("Use compact layout when paired with other dense blocks."),
});

export const TruthBreakdownTablePropsSchema = z.object({
  editable: z
    .boolean()
    .optional()
    .describe("Show quick edit trigger for ledger inputs."),
});

export const PurchaseImpactCardPropsSchema = z.object({
  allowPriceSlider: z
    .boolean()
    .optional()
    .describe("Enable interactive price slider when a purchase is being evaluated."),
});

export const QuickOffsetTogglesPropsSchema = z.object({});

export const BillTimelinePropsSchema = z.object({});

export const BillActionListPropsSchema = z.object({
  filter: BillFilterSchema.optional().describe(
    "'movable' when user asks which bills can move/delay, 'before_payday' for upcoming bills before payday, 'all' for full list."
  ),
  highlightIds: z
    .array(z.string())
    .max(8)
    .optional()
    .describe("Bill IDs from the provided summary ONLY. Never invent IDs."),
});

export const SubscriptionCutDeckPropsSchema = z.object({
  onlyBeforePayday: z
    .boolean()
    .optional()
    .describe("Filter to subscriptions charging before payday."),
  highlightIds: z
    .array(z.string())
    .max(8)
    .optional()
    .describe("Subscription IDs from the provided summary ONLY. Highlight rarely used or wasteful ones."),
});

export const CashflowReliefBarPropsSchema = z.object({});

export const NextQuestionChipsPropsSchema = z.object({
  chips: z
    .array(z.string().max(60))
    .max(3)
    .describe(
      "2 to 3 short follow-up questions with ZERO digits, ZERO currency symbols, and NO yes/no echo."
    ),
});

export const ScenarioControlPropsSchema = z.object({});

export const COMPONENT_DESCRIPTIONS = {
  Stack: "Root vertical layout container. Must always be the root component.",
  Columns: "Two-column layout for exactly 2 complementary content blocks side by side.",
  VerdictBanner:
    "Primary verdict headline banner. Always place first to answer the user's question immediately.",
  HeadroomClearanceMeter:
    "Visual headroom gauge, daily spending allowance, and expandable ledger formula. Use when user asks how much they can spend per day or wants a clearance gauge.",
  TruthBreakdownTable:
    "Full itemized breakdown of Balance - Bills - Subs - Essentials - Buffer + Offsets - Purchase. Use when user asks WHY headroom is low or wants to inspect the math.",
  PurchaseImpactCard:
    "Evaluates the active purchase with before/after headroom and an interactive price slider. Always include with allowPriceSlider=true when hasPurchase is true.",
  QuickOffsetToggles:
    "Instant 0ms saving-lever toggles to recover cashflow. Recovery block: only include when status !== 'SAFE' or user asks what to cut.",
  BillTimeline:
    "Chronological timeline of bills due between today and effective payday.",
  BillActionList:
    "Actionable bill list with Mark Paid and Move Past Payday controls. Use filter='movable' when user asks which bills can move.",
  SubscriptionCutDeck:
    "Interactive subscription deck with monthly and annualized savings toggles. Use when user asks about subscriptions, wasting money, or what to cancel/cut.",
  CashflowReliefBar:
    "Recovery progress bar showing how close toggles/cuts get to SAFE. Recovery block: ONLY include when status !== 'SAFE'.",
  NextQuestionChips:
    "2 to 3 clickable follow-up question chips placed LAST. Must contain NO digits and NO money words.",
  ScenarioControl:
    "Interactive 0-14 day payday delay stepper. Always include when hasDelay is true or user asks about late/delayed payday.",
} as const;

export const HEADROOM_PROMPT_OPTIONS: PromptOptions = {
  preamble:
    "You are the UI composer for HEADROOM, a zero-chat personal finance workspace. You NEVER write prose, explanations, or numbers. You ONLY compose OpenUI Lang using the provided component library.",
  additionalRules: [
    "Answer the question first: always start with VerdictBanner before any detail block.",
    "Maximum 5 content blocks total (excluding Stack and Columns). Root must always be Stack.",
    "Use Columns only to pair 2 complementary content blocks.",
    "At most ONE instance of each component. Never duplicate a component.",
    "Recovery blocks (CashflowReliefBar, QuickOffsetToggles) ONLY when status !== 'SAFE' (unless user explicitly asks what to cut to survive).",
    "When status === 'SAFE', NEVER include CashflowReliefBar.",
    "When hasDelay is true or user mentions payday delay/late salary, MUST include ScenarioControl.",
    "When hasPurchase is true, MUST include PurchaseImpactCard(true).",
    "When user asks why headroom is low, MUST include TruthBreakdownTable.",
    "When user asks how much they can spend per day, MUST include HeadroomClearanceMeter.",
    "When user asks which bills can move, MUST include BillActionList(\"movable\", ...).",
    "When user asks which subscriptions are wasted or what to cancel, MUST include SubscriptionCutDeck with onlyBeforePayday=true or non-empty highlightIds from summary.subscriptions.",
    "Multi-topic intents get one block per topic, VerdictBanner first.",
    "highlightIds must ONLY contain exact IDs from the provided summary. Never invent IDs.",
    "Out-of-scope questions (crypto, stocks, taxes, weather, general chat, anything outside payday cashflow/bills/subscriptions/purchases) MUST return ONLY: root = Stack([v]) and v = VerdictBanner(\"out_of_scope\") with NO other blocks and NO NextQuestionChips.",
    "Place NextQuestionChips last (except for out_of_scope) with 2-3 short questions containing ZERO digits, ZERO currency symbols, and ZERO numbers.",
    "NEVER emit any money amount, total, percentage, date, or status word in any prop string.",
    "When uncertain, choose fewer blocks — a wrong block is worse than a missing one.",
  ],
  examples: [
    `root = Stack([v, cols, chips])
v = VerdictBanner("overview")
cols = Columns([meter], [tbl])
meter = HeadroomClearanceMeter(false)
tbl = TruthBreakdownTable(true)
chips = NextQuestionChips(["Which bills are due soon?", "What subscriptions can I trim?"])`,
    `root = Stack([v])
v = VerdictBanner("out_of_scope")`,
  ],
};
