"use client";

import React from "react";
import { Pencil } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function TruthBreakdownTable({ editable = false }: { editable?: boolean }) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const { openEditDrawer, isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number, showSign = false) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency, showSign);

  const rows: { label: string; value: number; sign?: boolean; note?: string; bold?: boolean }[] = [
    {
      label: "Current balance",
      value: state.currentBalance,
      note: res.balanceStale ? `Unconfirmed (${state.balanceConfirmedOn})` : "Confirmed today",
    },
    {
      label: "Upcoming bills before payday",
      value: -res.upcomingBillsTotal,
      note: `${res.upcomingBills.length} bill${res.upcomingBills.length === 1 ? "" : "s"}`,
    },
    {
      label: "Upcoming subscriptions",
      value: -res.upcomingSubsTotal,
      note: `${res.upcomingSubs.length} active before payday`,
    },
    {
      label: "Remaining daily essentials",
      value: -res.remainingEssentialsTotal,
      note: `${fmt(state.dailyEssentialRate)}/day`,
    },
    {
      label: "Protected buffer",
      value: -state.protectedBuffer,
      note: "Untouchable floor",
    },
  ];

  if (res.activeOffsetSavings > 0) {
    rows.push({
      label: "Active offset savings",
      value: res.activeOffsetSavings,
      sign: true,
      note: "Clamped to essentials",
    });
  }

  if (state.activePurchase) {
    rows.push({
      label: `Purchase: ${state.activePurchase.label}`,
      value: -state.activePurchase.amount,
      note: "Simulated impact",
    });
  }

  const finalColor =
    res.status === "SAFE"
      ? "text-safe-fg"
      : res.status === "TIGHT"
        ? "text-tight-fg"
        : "text-over-fg";

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Ledger Breakdown</h3>
          <p className="text-xs text-ink-2">Exact deterministic math behind your headroom</p>
        </div>
        {editable && (
          <button
            type="button"
            onClick={openEditDrawer}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit inputs
          </button>
        )}
      </div>

      <div className="divide-y divide-line text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <div className="truncate font-medium text-ink">{row.label}</div>
              {row.note && <div className="text-xs text-ink-2">{row.note}</div>}
            </div>
            <div
              className={`num shrink-0 font-medium ${
                row.value > 0 && row.sign ? "text-safe-fg" : "text-ink"
              }`}
            >
              {fmt(row.value, row.sign)}
            </div>
          </div>
        ))}

        <div className="flex items-center justify-between gap-3 pt-3">
          <div className="font-semibold text-ink">
            {state.activePurchase ? "Post-purchase headroom" : "Available headroom"}
          </div>
          <div className={`num text-base font-bold ${finalColor}`}>
            {fmt(res.postPurchaseHeadroom, true)}
          </div>
        </div>
      </div>
    </section>
  );
}
