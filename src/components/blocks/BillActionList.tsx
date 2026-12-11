"use client";

import React, { useEffect, useState } from "react";
import {
  addDays,
  computeHeadroom,
  diffInDays,
  formatMoney,
  formatMoneyCompact,
  localToday,
  type BillItem,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

type BillFilter = "all" | "before_payday" | "movable";

export function BillActionList({
  filter: initialFilter = "before_payday",
  highlightIds = [],
}: {
  filter?: BillFilter;
  highlightIds?: string[];
}) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const markBillPaid = useHeadroomStore((s) => s.markBillPaid);
  const moveBill = useHeadroomStore((s) => s.moveBill);
  const { isMobile } = useWorkspace();

  const [activeFilter, setActiveFilter] = useState<BillFilter>(initialFilter);
  const [confirmBill, setConfirmBill] = useState<BillItem | null>(null);

  useEffect(() => {
    setActiveFilter(initialFilter);
  }, [initialFilter]);

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const highlightSet = new Set(highlightIds);
  const fmt = (n: number) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency);

  const bills = state.bills.filter((b) => {
    if (b.status === "paid") return activeFilter === "all";
    if (activeFilter === "before_payday") return b.dueDate <= res.payday;
    if (activeFilter === "movable") return b.dueDate <= res.payday && !b.essential;
    return true;
  });

  // Fallback for movable: if all bills are marked essential, show upcoming bills that haven't been moved yet
  const displayedBills =
    activeFilter === "movable" && bills.length === 0
      ? state.bills.filter((b) => b.status === "upcoming" && b.dueDate <= res.payday)
      : bills;

  const afterPaydayDate = addDays(res.payday, 2);

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">Bills & Actions</h3>
        <div className="inline-flex rounded-lg border border-line bg-canvas p-0.5 text-xs">
          {(["all", "before_payday", "movable"] as BillFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setActiveFilter(f)}
              className={`min-h-[32px] rounded-md px-2.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink ${
                activeFilter === f
                  ? "bg-card text-ink shadow-sm"
                  : "text-ink-2 hover:text-ink"
              }`}
            >
              {f === "all" ? "All" : f === "before_payday" ? "Before payday" : "Movable"}
            </button>
          ))}
        </div>
      </div>

      {displayedBills.length === 0 ? (
        <p className="rounded-lg bg-canvas px-3.5 py-3 text-sm text-ink-2">
          Nothing matches this filter.
        </p>
      ) : (
        <div className="divide-y divide-line">
          {displayedBills.map((bill) => {
            const days = diffInDays(today, bill.dueDate);
            const isHighlighted = highlightSet.has(bill.id);
            const isMovedPast = bill.dueDate > res.payday;
            const isPaid = bill.status === "paid";

            return (
              <div
                key={bill.id}
                className={`flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0 ${
                  isHighlighted ? "-mx-2 rounded-lg bg-tight-bg/40 px-2" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`truncate text-sm font-medium ${
                        isPaid ? "text-ink-2 line-through" : "text-ink"
                      }`}
                    >
                      {bill.name}
                    </span>
                    {!bill.essential && (
                      <span className="rounded bg-[#EFECE4] px-1.5 py-0.5 text-[10px] font-semibold text-ink-2">
                        Flexible
                      </span>
                    )}
                    {isMovedPast && !isPaid && (
                      <span className="rounded bg-tight-bg px-1.5 py-0.5 text-[10px] font-semibold text-tight-fg">
                        Moved past payday
                      </span>
                    )}
                  </div>
                  <div className="num text-xs text-ink-2">
                    {isPaid
                      ? "Paid"
                      : days < 0
                        ? `${Math.abs(days)}d overdue (${bill.dueDate})`
                        : days === 0
                          ? `Due today (${bill.dueDate})`
                          : `Due in ${days}d (${bill.dueDate})`}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="num text-sm font-bold text-ink">
                    {fmt(bill.amount)}
                  </span>
                  {!isPaid && (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmBill(bill)}
                        className="min-h-[38px] rounded-lg border border-line bg-canvas px-2.5 text-xs font-medium text-ink hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                      >
                        Mark paid
                      </button>
                      {!isMovedPast ? (
                        <button
                          type="button"
                          onClick={() => moveBill(bill.id, afterPaydayDate)}
                          className="min-h-[38px] rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-ink hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                        >
                          Move past payday
                        </button>
                      ) : (
                        bill.originalDueDate && (
                          <button
                            type="button"
                            onClick={() => moveBill(bill.id, bill.originalDueDate!)}
                            className="min-h-[38px] rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                          >
                            Restore date
                          </button>
                        )
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Exact §6.2 markBillPaid confirmation dialog */}
      {confirmBill && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mark-paid-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-line bg-card p-5 shadow-lg">
            <h4 id="mark-paid-title" className="text-base font-bold text-ink">
              Was this already taken out of your balance?
            </h4>
            <p className="num mt-1.5 text-sm text-ink-2">
              {confirmBill.name} ({fmt(confirmBill.amount)})
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmBill(null)}
                className="min-h-[44px] rounded-lg border border-line bg-card px-4 text-sm font-medium text-ink-2 hover:bg-canvas"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  markBillPaid(confirmBill.id, false);
                  setConfirmBill(null);
                }}
                className="min-h-[44px] rounded-lg border border-line bg-canvas px-4 text-sm font-semibold text-ink hover:bg-[#EFECE4]"
              >
                No (deduct now)
              </button>
              <button
                type="button"
                onClick={() => {
                  markBillPaid(confirmBill.id, true);
                  setConfirmBill(null);
                }}
                className="min-h-[44px] rounded-lg bg-ink px-4 text-sm font-semibold text-canvas hover:opacity-90"
              >
                Yes (already deducted)
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
