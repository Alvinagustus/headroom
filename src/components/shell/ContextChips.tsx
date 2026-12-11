"use client";

import React from "react";
import { X } from "lucide-react";
import { formatMoney, formatMoneyCompact } from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function ContextChips() {
  const currency = useHeadroomStore((s) => s.state.currency);
  const purchase = useHeadroomStore((s) => s.state.activePurchase);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const setActivePurchase = useHeadroomStore((s) => s.setActivePurchase);
  const setPaydayShift = useHeadroomStore((s) => s.setPaydayShift);
  const { isMobile } = useWorkspace();

  if (!purchase && paydayShiftDays === 0) return null;

  const fmt = (n: number) =>
    isMobile ? formatMoneyCompact(n, currency) : formatMoney(n, currency);

  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Active scenario filters">
      {purchase && (
        <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-line bg-card pl-3 pr-1.5 text-xs font-medium text-ink">
          <span className="num">
            Purchase: {purchase.label} ({fmt(purchase.amount)})
          </span>
          <button
            type="button"
            aria-label="Remove purchase context"
            onClick={() => setActivePurchase(undefined)}
            className="flex h-6 w-6 items-center justify-center rounded-full text-ink-2 hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      )}

      {paydayShiftDays > 0 && (
        <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-line bg-card pl-3 pr-1.5 text-xs font-medium text-ink">
          <span className="num">Payday +{paydayShiftDays}d</span>
          <button
            type="button"
            aria-label="Remove payday delay context"
            onClick={() => setPaydayShift(0)}
            className="flex h-6 w-6 items-center justify-center rounded-full text-ink-2 hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </span>
      )}
    </div>
  );
}
