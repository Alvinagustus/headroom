"use client";

import React from "react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
  nextChargeDate,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function SubscriptionCutDeck({
  onlyBeforePayday = false,
  highlightIds = [],
}: {
  onlyBeforePayday?: boolean;
  highlightIds?: string[];
}) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const toggleSubscriptionCut = useHeadroomStore((s) => s.toggleSubscriptionCut);
  const { isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const highlightSet = new Set(highlightIds);
  const fmt = (n: number) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency);

  const subs = state.subscriptions.filter((s) => {
    if (!onlyBeforePayday) return true;
    const nextDate = nextChargeDate(s.billingDate, state.balanceConfirmedOn);
    return nextDate <= res.payday;
  });

  if (subs.length === 0) {
    return (
      <section className="min-w-0 rounded-xl border border-line bg-card p-5">
        <h3 className="text-sm font-semibold text-ink">Subscriptions</h3>
        <p className="mt-1 text-sm text-ink-2">No subscriptions tracked.</p>
      </section>
    );
  }

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Subscriptions</h3>
          <p className="num text-xs text-ink-2">
            Active: {fmt(res.annualizedActiveSubs)}/yr
            {res.annualizedCutSavings > 0
              ? ` · Cutting saves ${fmt(res.annualizedCutSavings)}/yr`
              : ""}
          </p>
        </div>
        {onlyBeforePayday && (
          <span className="rounded-full bg-canvas px-2.5 py-0.5 text-xs font-medium text-ink-2">
            Before payday
          </span>
        )}
      </div>

      <div className="space-y-2">
        {subs.map((sub) => {
          const isCut = sub.status === "marked_cut";
          const isHighlighted = highlightSet.has(sub.id);
          const nextCharge = nextChargeDate(sub.billingDate, state.balanceConfirmedOn);

          return (
            <div
              key={sub.id}
              className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition-colors ${
                isCut
                  ? "border-safe-fg/40 bg-safe-bg/50"
                  : isHighlighted
                    ? "border-tight-fg/40 bg-tight-bg/40"
                    : "border-line bg-canvas/40"
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`truncate text-sm font-medium ${
                      isCut ? "text-ink-2 line-through" : "text-ink"
                    }`}
                  >
                    {sub.name}
                  </span>
                  {isHighlighted && !isCut && (
                    <span className="rounded bg-tight-bg px-1.5 py-0.5 text-[10px] font-bold text-tight-fg">
                      REVIEW
                    </span>
                  )}
                </div>
                <div className="num text-xs text-ink-2">
                  {sub.lastUsedNote ? `${sub.lastUsedNote} · ` : ""}
                  Next {nextCharge}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="num text-right">
                  <div className="text-sm font-bold text-ink">
                    {fmt(sub.monthlyCost)}/mo
                  </div>
                  <div className="text-[11px] text-ink-2">
                    {fmt(sub.monthlyCost * 12)}/yr
                  </div>
                </div>
                <button
                  type="button"
                  aria-pressed={isCut}
                  onClick={() => toggleSubscriptionCut(sub.id)}
                  className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                    isCut
                      ? "border-safe-fg bg-safe-fg text-white"
                      : "border-line bg-card text-ink hover:bg-canvas"
                  }`}
                >
                  {isCut ? "Marked cut" : "Cut"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
