"use client";

import React from "react";
import { Calendar, AlertCircle } from "lucide-react";
import {
  computeHeadroom,
  diffInDays,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function BillTimeline() {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const { isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency);

  const sorted = [...res.upcomingBills].sort((a, b) =>
    a.dueDate.localeCompare(b.dueDate)
  );

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-ink-2" />
          <h3 className="text-sm font-semibold text-ink">Bill Timeline</h3>
        </div>
        <span className="num text-xs text-ink-2">
          Today → {res.payday} ({fmt(res.upcomingBillsTotal)})
        </span>
      </div>

      {sorted.length === 0 ? (
        <p className="rounded-lg bg-canvas px-3.5 py-3 text-sm text-ink-2">
          No bills before payday.
        </p>
      ) : (
        <ol className="relative space-y-2.5 border-l-2 border-line pl-4">
          {sorted.map((bill) => {
            const days = diffInDays(today, bill.dueDate);
            const isOverdue = bill.dueDate < today;
            return (
              <li key={bill.id} className="relative flex items-center justify-between gap-3">
                <span
                  className={`absolute -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-card ${
                    isOverdue ? "bg-over-fg" : "bg-ink"
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-ink">
                      {bill.name}
                    </span>
                    {isOverdue && (
                      <span className="inline-flex items-center gap-0.5 rounded bg-over-bg px-1.5 py-0.5 text-[10px] font-bold text-over-fg">
                        <AlertCircle className="h-3 w-3" />
                        OVERDUE
                      </span>
                    )}
                  </div>
                  <div className="num text-xs text-ink-2">
                    {bill.dueDate} ·{" "}
                    {isOverdue
                      ? `${Math.abs(days)}d overdue`
                      : days === 0
                        ? "Due today"
                        : `Due in ${days}d`}
                  </div>
                </div>
                <span className="num shrink-0 text-sm font-semibold text-ink">
                  {fmt(bill.amount)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
