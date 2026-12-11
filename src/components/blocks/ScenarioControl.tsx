"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function ScenarioControl() {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const setPaydayShift = useHeadroomStore((s) => s.setPaydayShift);
  const { isMobile } = useWorkspace();

  const today = localToday();
  const baseRes = computeHeadroom(state, today, 0);
  const shiftedRes = computeHeadroom(state, today, paydayShiftDays);
  const extraEssentials =
    shiftedRes.remainingEssentialsTotal - baseRes.remainingEssentialsTotal;

  const fmt = (n: number) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency);

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Payday Delay Scenario</h3>
          <p className="num text-xs text-ink-2">
            Effective payday: {shiftedRes.payday} ({shiftedRes.daysUntilPayday}d left)
          </p>
        </div>
        <span className="num rounded-full bg-canvas px-2.5 py-1 text-xs font-bold text-ink">
          +{paydayShiftDays} day{paydayShiftDays === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          aria-label="Decrease payday delay by 1 day"
          disabled={paydayShiftDays <= 0}
          onClick={() => setPaydayShift(paydayShiftDays - 1)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink hover:bg-[#EFECE4] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Minus className="h-4 w-4" />
        </button>

        <input
          type="range"
          aria-label="Payday delay in days"
          min={0}
          max={14}
          step={1}
          value={paydayShiftDays}
          onChange={(e) => setPaydayShift(Number(e.target.value), false)}
          className="ledger-range w-full"
        />

        <button
          type="button"
          aria-label="Increase payday delay by 1 day"
          disabled={paydayShiftDays >= 14}
          onClick={() => setPaydayShift(paydayShiftDays + 1)}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-ink hover:bg-[#EFECE4] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between rounded-lg bg-canvas px-3.5 py-2 text-xs">
        <span className="text-ink-2">Live runway impact</span>
        <span
          className={`num font-semibold ${
            extraEssentials > 0 ? "text-over-fg" : "text-ink"
          }`}
        >
          {extraEssentials > 0
            ? `-${fmt(extraEssentials)} extra essentials`
            : "No delay impact"}
        </span>
      </div>
    </section>
  );
}
