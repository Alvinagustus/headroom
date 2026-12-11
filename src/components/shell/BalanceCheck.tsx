"use client";

import React from "react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function BalanceCheck({ onOpenEdit }: { onOpenEdit: () => void }) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const confirmBalance = useHeadroomStore((s) => s.confirmBalance);
  const { isMobile } = useWorkspace();

  const res = computeHeadroom(state, localToday(), paydayShiftDays);
  if (!res.balanceStale) return null;

  const formatted = isMobile
    ? formatMoneyCompact(state.currentBalance, state.currency)
    : formatMoney(state.currentBalance, state.currency);

  return (
    <div
      role="region"
      aria-label="Daily balance confirmation"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F3D99B] bg-[#FFFBEB] px-4 py-3 text-sm"
    >
      <p className="num font-medium text-ink">
        Balance still <strong className="font-bold">{formatted}</strong>?{" "}
        <span className="text-xs text-ink-2">
          (Last confirmed {state.balanceConfirmedOn})
        </span>
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => confirmBalance(state.currentBalance)}
          className="min-h-[38px] rounded-lg bg-ink px-3.5 text-xs font-semibold text-canvas hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          Yes
        </button>
        <button
          type="button"
          onClick={onOpenEdit}
          className="min-h-[38px] rounded-lg border border-line bg-card px-3.5 text-xs font-semibold text-ink hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          Edit
        </button>
      </div>
    </div>
  );
}
