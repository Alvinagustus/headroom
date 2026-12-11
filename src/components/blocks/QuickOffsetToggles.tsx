"use client";

import React from "react";
import { Plus } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function QuickOffsetToggles() {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const toggleOffset = useHeadroomStore((s) => s.toggleOffset);
  const { openEditDrawer, isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number, showSign = false) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency, showSign);

  if (state.offsets.length === 0) {
    return (
      <section className="min-w-0 rounded-xl border border-line bg-card p-5">
        <h3 className="text-sm font-semibold text-ink">Quick Offsets</h3>
        <p className="mt-1 text-sm text-ink-2">Add a saving idea to test instant recovery.</p>
        <button
          type="button"
          onClick={openEditDrawer}
          className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line bg-canvas px-3.5 text-xs font-medium text-ink hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
        >
          <Plus className="h-3.5 w-3.5" />
          Add a saving idea
        </button>
      </section>
    );
  }

  const remainingAvailable = state.offsets
    .filter((o) => !o.active)
    .reduce((acc, o) => acc + o.savingsAmount, 0);

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Quick Offsets</h3>
        <span className="num rounded-full bg-safe-bg px-2.5 py-0.5 text-xs font-semibold text-safe-fg">
          {res.activeOffsetSavings > 0
            ? `${fmt(res.activeOffsetSavings, true)} active`
            : `${fmt(remainingAvailable, true)} available to recover`}
        </span>
      </div>

      <div className="space-y-2">
        {state.offsets.map((offset) => (
          <button
            key={offset.id}
            type="button"
            aria-pressed={offset.active}
            onClick={() => toggleOffset(offset.id)}
            className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 ${
              offset.active
                ? "border-safe-fg/40 bg-safe-bg/60"
                : "border-line bg-canvas/50 hover:bg-canvas"
            }`}
          >
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-ink">
                {offset.label}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="num text-sm font-semibold text-safe-fg">
                {fmt(offset.savingsAmount, true)}
              </span>
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  offset.active ? "bg-safe-fg" : "bg-[#D6D3CA]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    offset.active ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
