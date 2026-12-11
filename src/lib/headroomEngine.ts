export type CurrencyCode = "USD" | "IDR";
export type HeadroomStatus = "SAFE" | "TIGHT" | "OVER_LIMIT";
export type StatusReason =
  | "safe"
  | "purchase_exceeds_headroom"
  | "committed_costs_exceed_balance"
  | "below_owed_after_payday"
  | "thin_runway";

export interface BillItem {
  id: string;
  name: string;
  amount: number;
  dueDate: string;
  originalDueDate?: string;
  status: "upcoming" | "paid";
  essential: boolean;
  recurring: boolean;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  monthlyCost: number;
  billingDate: string;
  category: "streaming" | "software" | "fitness" | "delivery" | "other";
  status: "active" | "marked_cut";
  lastUsedNote?: string;
}

export interface OffsetLever {
  id: string;
  label: string;
  savingsAmount: number;
  active: boolean;
}

export interface PurchaseContext {
  label: string;
  amount: number;
}

export interface FinancialState {
  currency: CurrencyCode;
  paydayDate: string;
  currentBalance: number;
  balanceConfirmedOn: string;
  dailyEssentialRate: number;
  protectedBuffer: number;
  bills: BillItem[];
  subscriptions: SubscriptionItem[];
  offsets: OffsetLever[];
  activePurchase?: PurchaseContext;
  presetId: string;
  presetLabel: string;
  /** ISO date the preset dates were generated for. Enables rebasing. */
  presetBuiltOn?: string;
  /** True once the user edits a preset by hand; disables rebasing. */
  dirty?: boolean;
}

const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const pad = (n: number) => String(n).padStart(2, "0");
const money = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => money(values.reduce((a, b) => a + b, 0));

export const diffInDays = (from: string, to: string) =>
  Math.round((utc(to) - utc(from)) / DAY);

export const addDays = (iso: string, n: number) =>
  new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);

export const localToday = (now = new Date()) =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last)))
    .toISOString()
    .slice(0, 10);
}

/** Next monthly charge on/after `from`, anchored on the original billing day. */
export function nextChargeDate(anchor: string, from: string): string {
  if (anchor >= from) return anchor;
  // 600 months guards against malformed input; the loop always advances.
  for (let k = 1; k <= 600; k++) {
    const date = addMonths(anchor, k);
    if (date >= from) return date;
  }
  return anchor;
}

export interface HeadroomResult {
  payday: string;
  daysUntilPayday: number;
  paydayReached: boolean;
  balanceStale: boolean;
  overdueBills: BillItem[];
  upcomingBills: BillItem[];
  upcomingBillsTotal: number;
  owedAfterPayday: number;
  upcomingSubs: SubscriptionItem[];
  upcomingSubsTotal: number;
  annualizedActiveSubs: number;
  annualizedCutSavings: number;
  remainingEssentialsTotal: number;
  activeOffsetSavings: number;
  baseHeadroom: number;
  adjustedHeadroom: number;
  postPurchaseHeadroom: number;
  dailyAllowanceBefore: number;
  dailyAllowanceAfter: number;
  runwayDaysAfter: number | null;
  status: HeadroomStatus;
  statusReason: StatusReason;
}

export function computeHeadroom(
  state: FinancialState,
  today: string,
  paydayShiftDays = 0
): HeadroomResult {
  const payday = addDays(state.paydayDate, paydayShiftDays);
  const daysUntilPayday = Math.max(0, diffInDays(today, payday));

  const unpaid = state.bills.filter((b) => b.status === "upcoming");
  const upcomingBills = unpaid.filter((b) => b.dueDate <= payday);
  const overdueBills = upcomingBills.filter((b) => b.dueDate < today);
  const upcomingBillsTotal = sum(upcomingBills.map((b) => b.amount));
  const owedAfterPayday = sum(
    unpaid
      .filter(
        (b) =>
          b.originalDueDate !== undefined &&
          b.originalDueDate <= payday &&
          b.dueDate > payday
      )
      .map((b) => b.amount)
  );

  const activeSubs = state.subscriptions.filter((s) => s.status === "active");
  const upcomingSubs = activeSubs
    .map((s) => ({
      ...s,
      billingDate: nextChargeDate(s.billingDate, state.balanceConfirmedOn),
    }))
    .filter((s) => s.billingDate <= payday);
  const upcomingSubsTotal = sum(upcomingSubs.map((s) => s.monthlyCost));

  const annualizedActiveSubs = sum(activeSubs.map((s) => s.monthlyCost * 12));
  const annualizedCutSavings = sum(
    state.subscriptions
      .filter((s) => s.status === "marked_cut")
      .map((s) => s.monthlyCost * 12)
  );

  const remainingEssentialsTotal = money(
    state.dailyEssentialRate *
      Math.max(0, diffInDays(state.balanceConfirmedOn, payday))
  );
  const activeOffsetSavings = Math.min(
    sum(state.offsets.filter((o) => o.active).map((o) => o.savingsAmount)),
    remainingEssentialsTotal
  );

  const baseHeadroom = money(
    state.currentBalance -
      upcomingBillsTotal -
      upcomingSubsTotal -
      remainingEssentialsTotal -
      state.protectedBuffer
  );
  const adjustedHeadroom = money(baseHeadroom + activeOffsetSavings);
  const postPurchaseHeadroom = money(
    adjustedHeadroom - (state.activePurchase?.amount ?? 0)
  );

  let status: HeadroomStatus = "SAFE";
  let statusReason: StatusReason = "safe";
  if (postPurchaseHeadroom < 0) {
    status = "OVER_LIMIT";
    statusReason = state.activePurchase
      ? "purchase_exceeds_headroom"
      : "committed_costs_exceed_balance";
  } else if (postPurchaseHeadroom < owedAfterPayday) {
    status = "TIGHT";
    statusReason = "below_owed_after_payday";
  } else if (postPurchaseHeadroom < state.dailyEssentialRate * 2) {
    status = "TIGHT";
    statusReason = "thin_runway";
  }

  const allowance = (h: number) =>
    daysUntilPayday > 0 ? Math.floor(h / daysUntilPayday) : 0;

  return {
    payday,
    daysUntilPayday,
    paydayReached: today >= payday,
    balanceStale: state.balanceConfirmedOn !== today,
    overdueBills,
    upcomingBills,
    upcomingBillsTotal,
    owedAfterPayday,
    upcomingSubs,
    upcomingSubsTotal,
    annualizedActiveSubs,
    annualizedCutSavings,
    remainingEssentialsTotal,
    activeOffsetSavings,
    baseHeadroom,
    adjustedHeadroom,
    postPurchaseHeadroom,
    dailyAllowanceBefore: allowance(adjustedHeadroom),
    dailyAllowanceAfter: allowance(postPurchaseHeadroom),
    runwayDaysAfter:
      state.dailyEssentialRate > 0
        ? Math.floor(Math.max(0, postPurchaseHeadroom) / state.dailyEssentialRate)
        : null,
    status,
    statusReason,
  };
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  showSign = false
): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : showSign && amount > 0 ? "+" : "";
  if (currency === "IDR") {
    return `${sign}Rp${Math.round(abs).toLocaleString("id-ID")}`;
  }
  return `${sign}$${abs.toLocaleString("en-US", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

/** Compact form for narrow viewports. IDR uses Indonesian decimals. */
export function formatMoneyCompact(
  amount: number,
  currency: CurrencyCode
): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const trim = (n: number, decimal: "." | ",") => {
    const r = Math.round(n * 100) / 100;
    return String(r).includes(".") ? String(r).replace(".", decimal) : String(r);
  };
  if (currency === "IDR") {
    if (abs >= 1_000_000_000) return `${sign}Rp${trim(abs / 1e9, ",")}M`;
    if (abs >= 1_000_000) return `${sign}Rp${trim(abs / 1e6, ",")}jt`;
    if (abs >= 1_000) return `${sign}Rp${trim(abs / 1e3, ",")}rb`;
    return `${sign}Rp${Math.round(abs)}`;
  }
  if (abs >= 1_000_000) return `${sign}$${trim(abs / 1e6, ".")}M`;
  if (abs >= 10_000) return `${sign}$${trim(abs / 1e3, ".")}k`;
  return formatMoney(amount, "USD");
}

export function getStatusCopy(
  state: FinancialState,
  result: HeadroomResult,
  compact = false
): { headline: string; detail: string } {
  const fmt = (n: number) =>
    compact ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency);

  switch (result.statusReason) {
    case "safe":
      return {
        headline: "You're clear.",
        detail: `After this, ${fmt(result.postPurchaseHeadroom)} is still free before payday.`,
      };
    case "purchase_exceeds_headroom":
      return {
        headline: "Not with this purchase.",
        detail: `It puts you ${fmt(Math.abs(result.postPurchaseHeadroom))} past what's already committed.`,
      };
    case "committed_costs_exceed_balance": {
      const needed = money(
        result.upcomingBillsTotal +
          result.upcomingSubsTotal +
          result.remainingEssentialsTotal +
          state.protectedBuffer -
          result.activeOffsetSavings
      );
      return {
        headline: "Your commitments already exceed your balance.",
        detail: `Bills, subscriptions and essentials come to ${fmt(needed)}; you have ${fmt(state.currentBalance)}.`,
      };
    }
    case "below_owed_after_payday":
      return {
        headline: "Fits today, breaks after payday.",
        detail: `You'd still owe ${fmt(result.owedAfterPayday)} the moment payday lands.`,
      };
    case "thin_runway":
      return {
        headline: "Technically fits — barely.",
        detail: `That leaves ${fmt(result.postPurchaseHeadroom)}, or about ${fmt(result.dailyAllowanceAfter)} a day for ${result.daysUntilPayday} days.`,
      };
  }
}
