"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function CashflowReliefBar() {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const { isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency);

  if (res.status === "SAFE") {
    return (
      <section className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[#CBE5D6] bg-[#F6FBF8] px-5 py-4 text-sm font-medium text-safe-fg">
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>You&apos;re clear — nothing to fix.</span>
      </section>
    );
  }

  const targetSafe = Math.max(state.dailyEssentialRate * 2, res.owedAfterPayday);
  const deficitToZero = Math.max(0, -res.postPurchaseHeadroom);
  const deficitToSafe = Math.max(0, targetSafe - res.postPurchaseHeadroom);
  const recovered = res.activeOffsetSavings;
  const totalNeeded = Math.max(1, recovered + deficitToSafe);
  const pct = Math.min(100, Math.round((recovered / totalNeeded) * 100));

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Cashflow Relief</h3>
          <p className="num text-xs text-ink-2">
            {deficitToZero > 0
              ? `Need ${fmt(deficitToZero)} to exit OVER LIMIT (${fmt(deficitToSafe)} to reach SAFE)`
              : `Need ${fmt(deficitToSafe)} more to move from TIGHT to SAFE`}
          </p>
        </div>
        <span className="num text-xs font-bold text-ink">{pct}% recovered</span>
      </div>

      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#ECEAE2]">
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            deficitToZero > 0 ? "bg-over-fg" : "bg-tight-fg"
          }`}
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
    </section>
  );
}
