"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function HeadroomClearanceMeter({ compact = false }: { compact?: boolean }) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const { isMobile } = useWorkspace();
  const [expanded, setExpanded] = useState(true);

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number, showSign = false) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency, showSign);

  const totalScale = Math.max(1, state.currentBalance);
  const committed =
    res.upcomingBillsTotal +
    res.upcomingSubsTotal +
    res.remainingEssentialsTotal +
    state.protectedBuffer -
    res.activeOffsetSavings;
  const purchase = state.activePurchase?.amount ?? 0;

  const committedPct = Math.min(100, Math.max(0, (committed / totalScale) * 100));
  const purchasePct = Math.min(
    100 - committedPct,
    Math.max(0, (purchase / totalScale) * 100)
  );
  const freePct = Math.max(0, 100 - committedPct - purchasePct);

  const barColor =
    res.status === "SAFE"
      ? "bg-safe-fg"
      : res.status === "TIGHT"
        ? "bg-tight-fg"
        : "bg-over-fg";

  const formulaParts = [
    fmt(state.currentBalance),
    `- ${fmt(res.upcomingBillsTotal)} bills`,
    `- ${fmt(res.upcomingSubsTotal)} subs`,
    `- ${fmt(res.remainingEssentialsTotal)} essentials`,
    `- ${fmt(state.protectedBuffer)} buffer`,
    ...(res.activeOffsetSavings > 0 ? [`+ ${fmt(res.activeOffsetSavings)} offsets`] : []),
    ...(purchase > 0 ? [`- ${fmt(purchase)} purchase`] : []),
    `= ${fmt(res.postPurchaseHeadroom)}`,
  ].join(" ");

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">Clearance & Daily Allowance</h3>
          <p className="text-xs text-ink-2">
            {res.paydayReached
              ? "Payday reached — update balance to start next cycle"
              : `${res.daysUntilPayday} days until payday (${res.payday})`}
          </p>
        </div>
        <div className="text-right">
          <div className="num text-xl font-bold leading-[1.1] text-ink">
            {fmt(Math.max(0, res.dailyAllowanceAfter))}
            <span className="text-xs font-normal text-ink-2">/day</span>
          </div>
          {!compact && state.activePurchase && (
            <div className="num text-xs text-ink-2">
              was {fmt(Math.max(0, res.dailyAllowanceBefore))}/day
            </div>
          )}
        </div>
      </div>

      {/* Segmented clearance bar */}
      <div className="mt-4">
        <div
          className="flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAE2]"
          role="img"
          aria-label={`Headroom status ${res.status}`}
        >
          <div
            className="h-full bg-[#C9C6BC] transition-all duration-200"
            style={{ width: `${committedPct}%` }}
            title="Committed costs + protected buffer"
          />
          {purchase > 0 && (
            <div
              className={`h-full transition-all duration-200 ${barColor}`}
              style={{ width: `${Math.max(4, purchasePct)}%` }}
              title="Active purchase"
            />
          )}
          {res.postPurchaseHeadroom > 0 && freePct > 0 && (
            <div
              className="h-full bg-safe-fg/80 transition-all duration-200"
              style={{ width: `${freePct}%` }}
              title="Safe headroom"
            />
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-2">
          <span>Committed & buffer</span>
          <span className="num font-semibold text-ink">
            Free headroom: {fmt(res.postPurchaseHeadroom, true)}
          </span>
        </div>
      </div>

      {/* Expandable mono formula */}
      <div className="mt-3 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex min-h-[36px] w-full items-center justify-between text-xs font-medium text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
        >
          <span>Ledger formula</span>
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {expanded && (
          <div className="formula num mt-1.5 overflow-x-auto rounded-lg bg-canvas px-3 py-2 text-ink">
            {formulaParts}
          </div>
        )}
      </div>
    </section>
  );
}
