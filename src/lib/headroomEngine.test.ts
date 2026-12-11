import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  computeHeadroom,
  diffInDays,
  formatMoney,
  formatMoneyCompact,
  getStatusCopy,
  localToday,
  nextChargeDate,
} from "./headroomEngine.ts";
import { buildPreset, rebasePreset } from "./presets.ts";

const TODAY = "2026-03-01";

describe("headroomEngine — §12 exact expectations", () => {
  it("1. tight_usd baseline", () => {
    const state = buildPreset("tight_usd", TODAY);
    const res = computeHeadroom(state, TODAY);
    expect(res.baseHeadroom).toBe(245);
    expect(res.adjustedHeadroom).toBe(245);
    expect(res.postPurchaseHeadroom).toBe(245);
    expect(res.upcomingBillsTotal).toBe(596);
    expect(res.upcomingSubsTotal).toBe(64);
    expect(res.remainingEssentialsTotal).toBe(495);
    expect(res.status).toBe("SAFE");
    expect(res.statusReason).toBe("safe");
    expect(res.dailyAllowanceBefore).toBe(27);
    expect(res.dailyAllowanceAfter).toBe(27);
    expect(res.daysUntilPayday).toBe(9);
    expect(res.paydayReached).toBe(false);
    expect(res.balanceStale).toBe(false);
  });

  it("2. tight_usd + $280 purchase", () => {
    const state = {
      ...buildPreset("tight_usd", TODAY),
      activePurchase: { label: "Headphones", amount: 280 },
    };
    const res = computeHeadroom(state, TODAY);
    expect(res.postPurchaseHeadroom).toBe(-35);
    expect(res.status).toBe("OVER_LIMIT");
    expect(res.statusReason).toBe("purchase_exceeds_headroom");
    const copy = getStatusCopy(state, res);
    expect(copy.headline).toBe("Not with this purchase.");
    expect(copy.detail).toContain("$35");
  });

  it("3. tight_usd + $280 + both offsets active", () => {
    const base = buildPreset("tight_usd", TODAY);
    const state = {
      ...base,
      activePurchase: { label: "Headphones", amount: 280 },
      offsets: base.offsets.map((o) => ({ ...o, active: true })),
    };
    const res = computeHeadroom(state, TODAY);
    expect(res.activeOffsetSavings).toBe(100);
    expect(res.adjustedHeadroom).toBe(345);
    expect(res.postPurchaseHeadroom).toBe(65);
    expect(res.status).toBe("TIGHT");
    expect(res.statusReason).toBe("thin_runway");
    expect(res.runwayDaysAfter).toBe(1);
    const copy = getStatusCopy(state, res);
    expect(copy.headline).toBe("Technically fits — barely.");
  });

  it("4. cut Fitness App + Design Cloud", () => {
    const base = buildPreset("tight_usd", TODAY);
    const state = {
      ...base,
      subscriptions: base.subscriptions.map((s) =>
        s.id === "s2" || s.id === "s3" ? { ...s, status: "marked_cut" as const } : s
      ),
    };
    const res = computeHeadroom(state, TODAY);
    expect(res.annualizedCutSavings).toBe(588);
    expect(res.upcomingSubsTotal).toBe(15);
    expect(res.baseHeadroom).toBe(294);
    expect(res.baseHeadroom - 245).toBe(49);
  });

  it("5. payday +3 days", () => {
    const state = buildPreset("tight_usd", TODAY);
    const res = computeHeadroom(state, TODAY, 3);
    expect(res.baseHeadroom).toBe(80);
    expect(res.daysUntilPayday).toBe(12);
    expect(res.remainingEssentialsTotal).toBe(660);
    expect(res.paydayReached).toBe(false);
    expect(res.payday).toBe("2026-03-13");
  });

  it("6. comfortable_usd + $280", () => {
    const state = {
      ...buildPreset("comfortable_usd", TODAY),
      activePurchase: { label: "Headphones", amount: 280 },
    };
    const res = computeHeadroom(state, TODAY);
    expect(res.baseHeadroom).toBe(1112);
    expect(res.postPurchaseHeadroom).toBe(832);
    expect(res.status).toBe("SAFE");
    expect(res.statusReason).toBe("safe");
  });

  it("7. idr_mode + 1,2 juta", () => {
    const state = {
      ...buildPreset("idr_mode", TODAY),
      activePurchase: { label: "Headphone", amount: 1_200_000 },
    };
    const res = computeHeadroom(state, TODAY);
    expect(res.baseHeadroom).toBe(1_130_000);
    expect(res.postPurchaseHeadroom).toBe(-70_000);
    expect(res.status).toBe("OVER_LIMIT");
    expect(res.statusReason).toBe("purchase_exceeds_headroom");
  });

  it("8-11. stale balance vs confirmed balance at T+1 and T+4", () => {
    const state = buildPreset("tight_usd", TODAY);
    const t1 = addDays(TODAY, 1);
    const t4 = addDays(TODAY, 4);

    // 8. T+1 unconfirmed
    const r8 = computeHeadroom(state, t1);
    expect(r8.baseHeadroom).toBe(245);
    expect(r8.balanceStale).toBe(true);

    // 9. T+1 confirmed 1650
    const r9 = computeHeadroom({ ...state, balanceConfirmedOn: t1 }, t1);
    expect(r9.baseHeadroom).toBe(300);
    expect(r9.balanceStale).toBe(false);

    // 10. T+4 unconfirmed
    const r10 = computeHeadroom(state, t4);
    expect(r10.baseHeadroom).toBe(245);
    expect(r10.balanceStale).toBe(true);

    // 11. T+4 confirmed 1650
    const r11 = computeHeadroom({ ...state, balanceConfirmedOn: t4 }, t4);
    expect(r11.baseHeadroom).toBe(480);
    expect(r11.balanceStale).toBe(false);
  });

  it("12-13. move rent past payday, then +$280", () => {
    const base = buildPreset("tight_usd", TODAY);
    const movedRent = {
      ...base,
      bills: base.bills.map((b) =>
        b.id === "b1"
          ? { ...b, originalDueDate: b.dueDate, dueDate: addDays(base.paydayDate, 2) }
          : b
      ),
    };

    // 12. move rent past payday
    const r12 = computeHeadroom(movedRent, TODAY);
    expect(r12.baseHeadroom).toBe(695);
    expect(r12.owedAfterPayday).toBe(450);
    expect(r12.status).toBe("SAFE");

    // 13. then +$280
    const r13 = computeHeadroom(
      { ...movedRent, activePurchase: { label: "Headphones", amount: 280 } },
      TODAY
    );
    expect(r13.postPurchaseHeadroom).toBe(415);
    expect(r13.status).toBe("TIGHT");
    expect(r13.statusReason).toBe("below_owed_after_payday");
  });

  it("14-15. paydayReached with shift & past effective payday", () => {
    const state = buildPreset("tight_usd", TODAY); // payday = 2026-03-10
    // 14. 1 day after original payday (2026-03-11), shift +3 -> effective 2026-03-13
    const r14 = computeHeadroom(state, "2026-03-11", 3);
    expect(r14.payday).toBe("2026-03-13");
    expect(r14.paydayReached).toBe(false);
    expect(r14.daysUntilPayday).toBe(2);

    // 15. 1 day past effective payday (2026-03-11, shift 0)
    const r15 = computeHeadroom(state, "2026-03-11", 0);
    expect(r15.paydayReached).toBe(true);
    expect(r15.daysUntilPayday).toBe(0);
    expect(r15.dailyAllowanceBefore).toBe(0);
    expect(r15.dailyAllowanceAfter).toBe(0);
  });

  it("16. T+5 overdue bills", () => {
    const state = buildPreset("tight_usd", TODAY);
    const t5 = addDays(TODAY, 5);
    const res = computeHeadroom(state, t5);
    expect(res.overdueBills.map((b) => b.id)).toEqual(["b1"]);
    expect(res.upcomingBillsTotal).toBe(596);
  });

  it("17. balance 100, no bills -> committed_costs_exceed_balance", () => {
    const base = buildPreset("tight_usd", TODAY);
    const state = { ...base, currentBalance: 100, bills: [], subscriptions: [] };
    const res = computeHeadroom(state, TODAY);
    expect(res.status).toBe("OVER_LIMIT");
    expect(res.statusReason).toBe("committed_costs_exceed_balance");
  });

  it("18. offset clamped to remainingEssentialsTotal", () => {
    const base = buildPreset("tight_usd", TODAY);
    const state = {
      ...base,
      offsets: [{ id: "o99", label: "Huge", savingsAmount: 99_999, active: true }],
    };
    const res = computeHeadroom(state, TODAY);
    expect(res.activeOffsetSavings).toBe(495);
    expect(res.adjustedHeadroom).toBe(245 + 495);
  });

  it("19-20. rebasePreset shifts clean presets and ignores dirty/custom/backwards", () => {
    const tight = buildPreset("tight_usd", TODAY);
    const t3 = addDays(TODAY, 3);
    const rebased = rebasePreset(tight, t3);
    expect(rebased.paydayDate).toBe(addDays(TODAY, 12));
    expect(rebased.balanceConfirmedOn).toBe(t3);
    expect(rebased.presetBuiltOn).toBe(t3);

    const resBase = computeHeadroom(rebased, t3);
    expect(resBase.baseHeadroom).toBe(245);
    expect(resBase.daysUntilPayday).toBe(9);

    const resPurchase = computeHeadroom(
      { ...rebased, activePurchase: { label: "Headphones", amount: 280 } },
      t3
    );
    expect(resPurchase.postPurchaseHeadroom).toBe(-35);

    // 20. dirty / custom / backwards unchanged
    const dirty = { ...tight, dirty: true };
    expect(rebasePreset(dirty, t3)).toBe(dirty);

    const custom = { ...tight, presetId: "custom_user" };
    expect(rebasePreset(custom, t3)).toBe(custom);

    const backwards = rebasePreset(tight, addDays(TODAY, -2));
    expect(backwards).toBe(tight);
  });

  it("21-22. addMonths, nextChargeDate, diffInDays, localToday", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-01-31", 2)).toBe("2026-03-31");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(nextChargeDate("2026-01-31", "2026-03-01")).toBe("2026-03-31");
    expect(nextChargeDate("2026-03-05", "2026-03-01")).toBe("2026-03-05");
    expect(diffInDays("2026-03-01", "2026-03-10")).toBe(9);
    expect(localToday(new Date(2026, 2, 1))).toBe("2026-03-01");
  });

  it("23. formatMoney & formatMoneyCompact (USD + IDR)", () => {
    expect(formatMoneyCompact(1_850_000, "IDR")).toBe("Rp1,85jt");
    expect(formatMoneyCompact(950_000, "IDR")).toBe("Rp950rb");
    expect(formatMoneyCompact(-70_000, "IDR")).toBe("-Rp70rb");
    expect(formatMoneyCompact(1_500_000_000, "IDR")).toBe("Rp1,5M");
    expect(formatMoneyCompact(500, "IDR")).toBe("Rp500");
    expect(formatMoneyCompact(12_500, "USD")).toBe("$12.5k");
    expect(formatMoneyCompact(1_250_000, "USD")).toBe("$1.25M");
    expect(formatMoneyCompact(-35, "USD")).toBe("-$35");
    expect(formatMoney(245, "USD", true)).toBe("+$245");
    expect(formatMoney(-35, "USD")).toBe("-$35");
    expect(formatMoney(12.5, "USD")).toBe("$12.50");
  });
});
