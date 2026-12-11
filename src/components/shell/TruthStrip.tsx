"use client";

import React from "react";
import { RotateCcw } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";
import { BurnEffect } from "./BurnEffect.tsx";

export function TruthStrip() {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const historyLen = useHeadroomStore((s) => s.history.length);
  const undo = useHeadroomStore((s) => s.undo);
  const { bannerMounted, isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number, showSign = false) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency, showSign);

  const headroomColor =
    res.status === "SAFE"
      ? "text-safe-fg"
      : res.status === "TIGHT"
        ? "text-tight-fg"
        : "text-over-fg";

  const showBurnHere = !bannerMounted && res.status === "OVER_LIMIT";

  return (
    <section
      aria-label="Live financial truth strip"
      className="relative overflow-hidden rounded-xl border border-line bg-card px-4 py-3.5 sm:px-5"
    >
      <div className="relative z-10 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-2">
            <span>Headroom</span>
            {res.balanceStale && (
              <span className="rounded bg-tight-bg px-1 text-[10px] font-semibold text-tight-fg">
                unconfirmed
              </span>
            )}
          </div>
          <div className={`num text-lg font-bold leading-[1.15] sm:text-xl ${headroomColor}`}>
            {fmt(res.postPurchaseHeadroom, true)}
          </div>
        </div>

        <div className="min-w-0 sm:border-l sm:border-line sm:pl-4">
          <div className="text-[11px] font-medium text-ink-2">Payday</div>
          <div className="num text-base font-bold leading-[1.15] text-ink sm:text-lg">
            {res.paydayReached ? "Reached" : `in ${res.daysUntilPayday}d`}
          </div>
        </div>

        <div className="min-w-0 sm:border-l sm:border-line sm:pl-4">
          <div className="text-[11px] font-medium text-ink-2">Protected Buffer</div>
          <div className="num text-base font-bold leading-[1.15] text-ink sm:text-lg">
            {fmt(state.protectedBuffer)}
          </div>
        </div>

        {res.owedAfterPayday > 0 ? (
          <div className="min-w-0 sm:border-l sm:border-line sm:pl-4">
            <div className="text-[11px] font-medium text-tight-fg">
              Owed after payday
            </div>
            <div className="num text-base font-bold leading-[1.15] text-tight-fg sm:text-lg">
              {fmt(res.owedAfterPayday)}
            </div>
          </div>
        ) : (
          <div className="min-w-0 sm:border-l sm:border-line sm:pl-4">
            <div className="text-[11px] font-medium text-ink-2">Daily Allowance</div>
            <div className="num text-base font-bold leading-[1.15] text-ink sm:text-lg">
              {fmt(Math.max(0, res.dailyAllowanceAfter))}/d
            </div>
          </div>
        )}

        {historyLen > 0 && (
          <div className="col-span-2 flex justify-end sm:col-span-1">
            <button
              type="button"
              onClick={undo}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-line bg-canvas px-3 text-xs font-semibold text-ink hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>
          </div>
        )}
      </div>

      <BurnEffect active={showBurnHere} />
    </section>
  );
}
