import {
  addDays,
  diffInDays,
  type FinancialState,
} from "./headroomEngine.ts";

export type PresetId = "tight_usd" | "comfortable_usd" | "idr_mode";
export const PRESET_IDS: PresetId[] = ["tight_usd", "comfortable_usd", "idr_mode"];

export function buildPreset(id: PresetId, today: string): FinancialState {
  const d = (n: number) => addDays(today, n);
  const bill = (
    billId: string,
    name: string,
    amount: number,
    inDays: number,
    essential = true
  ) => ({
    id: billId,
    name,
    amount,
    dueDate: d(inDays),
    status: "upcoming" as const,
    essential,
    recurring: true,
  });
  const sub = (
    subId: string,
    name: string,
    monthlyCost: number,
    inDays: number,
    category: "streaming" | "software" | "fitness",
    lastUsedNote: string
  ) => ({
    id: subId,
    name,
    monthlyCost,
    billingDate: d(inDays),
    category,
    status: "active" as const,
    lastUsedNote,
  });
  const lever = (leverId: string, label: string, savingsAmount: number) => ({
    id: leverId,
    label,
    savingsAmount,
    active: false,
  });

  if (id === "comfortable_usd") {
    return {
      currency: "USD",
      paydayDate: d(12),
      currentBalance: 3400,
      balanceConfirmedOn: today,
      dailyEssentialRate: 60,
      protectedBuffer: 500,
      bills: [
        bill("b1", "Rent Share", 900, 4),
        bill("b2", "Utilities & Fiber", 140, 7),
      ],
      subscriptions: [
        sub("s1", "Cloud Storage", 10, 5, "software", "Used daily"),
        sub("s2", "Video Streaming", 18, 10, "streaming", "Used weekly"),
      ],
      offsets: [
        lever("o1", "Cook at home (3 days)", 45),
        lever("o2", "Skip impulse checkout", 50),
      ],
      presetId: id,
      presetLabel: "Comfortable Buffer (USD)",
      presetBuiltOn: today,
    };
  }

  if (id === "idr_mode") {
    return {
      currency: "IDR",
      paydayDate: d(10),
      currentBalance: 6_500_000,
      balanceConfirmedOn: today,
      dailyEssentialRate: 120_000,
      protectedBuffer: 1_500_000,
      bills: [
        bill("b1", "Kost & Listrik", 1_850_000, 4),
        bill("b2", "Internet & Pulsa", 350_000, 7),
      ],
      subscriptions: [
        sub("s1", "Music & Video", 120_000, 3, "streaming", "Used daily"),
        sub("s2", "Gym Membership", 350_000, 8, "fitness", "Rarely visited this month"),
      ],
      offsets: [
        lever("o1", "Cook at home (4 days)", 240_000),
        lever("o2", "Fewer deliveries", 180_000),
        lever("o3", "Skip weekend hangout", 200_000),
      ],
      presetId: id,
      presetLabel: "Rupiah Demo (IDR)",
      presetBuiltOn: today,
    };
  }

  return {
    currency: "USD",
    paydayDate: d(9),
    currentBalance: 1650,
    balanceConfirmedOn: today,
    dailyEssentialRate: 55,
    protectedBuffer: 250,
    bills: [
      bill("b1", "Rent Share", 450, 4),
      bill("b2", "Electric & Water", 86, 5),
      bill("b3", "Mobile & Internet", 60, 7, false),
    ],
    subscriptions: [
      sub("s1", "Music Streaming", 15, 3, "streaming", "Used daily"),
      sub("s2", "Fitness App", 20, 6, "fitness", "Not opened in 3 weeks"),
      sub("s3", "Design Cloud", 29, 8, "software", "Used once this month"),
    ],
    offsets: [
      lever("o1", "Cook at home (4 days)", 60),
      lever("o2", "Skip weekend delivery", 40),
    ],
    presetId: "tight_usd",
    presetLabel: "Tight Month (USD)",
    presetBuiltOn: today,
  };
}

/**
 * Sample data decays: if the preset was built on an older day, every date is
 * shifted forward so the demo numbers stay reproducible.
 * Only pure sample state is rebased (no manual edits).
 */
export function rebasePreset(
  state: FinancialState,
  today: string
): FinancialState {
  if (!PRESET_IDS.includes(state.presetId as PresetId)) return state;
  if (state.dirty) return state;
  const anchor = state.presetBuiltOn ?? state.balanceConfirmedOn;
  const delta = diffInDays(anchor, today);
  if (delta <= 0) return state;
  const shift = (iso: string) => addDays(iso, delta);
  return {
    ...state,
    paydayDate: shift(state.paydayDate),
    balanceConfirmedOn: shift(state.balanceConfirmedOn),
    presetBuiltOn: today,
    bills: state.bills.map((b) => ({
      ...b,
      dueDate: shift(b.dueDate),
      originalDueDate: b.originalDueDate ? shift(b.originalDueDate) : undefined,
    })),
    subscriptions: state.subscriptions.map((s) => ({
      ...s,
      billingDate: shift(s.billingDate),
    })),
  };
}
