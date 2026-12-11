"use client";

import React, { useState } from "react";
import { CalendarCheck, Plus, Trash2, X } from "lucide-react";
import { addDays, formatMoney, localToday } from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";

export function EditDataDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const state = useHeadroomStore((s) => s.state);
  const updateNumbers = useHeadroomStore((s) => s.updateNumbers);
  const confirmBalance = useHeadroomStore((s) => s.confirmBalance);
  const startNewCycle = useHeadroomStore((s) => s.startNewCycle);
  const upsertBill = useHeadroomStore((s) => s.upsertBill);
  const removeBill = useHeadroomStore((s) => s.removeBill);
  const upsertSubscription = useHeadroomStore((s) => s.upsertSubscription);
  const removeSubscription = useHeadroomStore((s) => s.removeSubscription);
  const upsertOffset = useHeadroomStore((s) => s.upsertOffset);
  const removeOffset = useHeadroomStore((s) => s.removeOffset);

  const [newBillName, setNewBillName] = useState("");
  const [newBillAmt, setNewBillAmt] = useState("");
  const [newBillDate, setNewBillDate] = useState("");
  const [newBillEssential, setNewBillEssential] = useState(true);
  const [newSubName, setNewSubName] = useState("");
  const [newSubAmt, setNewSubAmt] = useState("");
  const [newSubDate, setNewSubDate] = useState("");
  const [newOffName, setNewOffName] = useState("");
  const [newOffAmt, setNewOffAmt] = useState("");
  const [cycleBalance, setCycleBalance] = useState("");
  const [cyclePayday, setCyclePayday] = useState("");

  // Local draft strings so typing core numbers commits 1 clean undo snapshot on blur
  const [balanceDraft, setBalanceDraft] = useState<string | null>(null);
  const [dailyDraft, setDailyDraft] = useState<string | null>(null);
  const [bufferDraft, setBufferDraft] = useState<string | null>(null);

  if (!open) return null;

  const today = localToday();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit financial data"
      className="fixed inset-0 z-50 flex justify-end bg-black/40"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-ink">Edit Ledger Data</h2>
            <p className="text-xs text-ink-2">
              Changes apply locally at 0 ms. Press Undo anytime.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close drawer"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-line text-ink hover:bg-canvas"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* New Pay Cycle (for returning on payday) */}
          <div className="rounded-xl border border-line bg-canvas/70 p-3.5">
            <div className="flex items-center gap-2 text-xs font-bold text-ink">
              <CalendarCheck className="h-3.5 w-3.5 text-safe-fg" />
              <span>Start New Pay Cycle</span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-2">
              Got paid? Enter your new balance &amp; next payday to roll recurring bills forward.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder={`Balance (${state.currency})`}
                value={cycleBalance}
                onChange={(e) => setCycleBalance(e.target.value)}
                className="num h-10 rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-ink"
              />
              <input
                type="date"
                aria-label="Next payday date"
                value={cyclePayday || addDays(today, 14)}
                onChange={(e) => setCyclePayday(e.target.value)}
                className="num h-10 rounded-lg border border-line bg-card px-2.5 text-xs font-medium text-ink"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const bal = Number(cycleBalance);
                if (!(bal > 0)) return;
                startNewCycle(cyclePayday || addDays(today, 14), bal);
                setCycleBalance("");
                setCyclePayday("");
                onClose();
              }}
              className="mt-2.5 h-9 w-full rounded-lg bg-ink text-xs font-semibold text-canvas hover:opacity-90 disabled:opacity-40"
              disabled={!(Number(cycleBalance) > 0)}
            >
              Roll into next pay cycle
            </button>
          </div>

          {/* Core numbers */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2">
              Core Numbers ({state.currency})
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-ink-2">
                Current Balance
                <input
                  type="number"
                  value={balanceDraft ?? String(state.currentBalance)}
                  onChange={(e) => setBalanceDraft(e.target.value)}
                  onBlur={() => {
                    if (balanceDraft !== null) {
                      const val = Number(balanceDraft);
                      if (Number.isFinite(val) && val !== state.currentBalance) {
                        confirmBalance(val);
                      }
                      setBalanceDraft(null);
                    }
                  }}
                  className="num mt-1 h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm font-semibold text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-2">
                Payday Date
                <input
                  type="date"
                  value={state.paydayDate}
                  onChange={(e) => updateNumbers({ paydayDate: e.target.value })}
                  className="num mt-1 h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm font-semibold text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-2">
                Daily Essentials
                <input
                  type="number"
                  value={dailyDraft ?? String(state.dailyEssentialRate)}
                  onChange={(e) => setDailyDraft(e.target.value)}
                  onBlur={() => {
                    if (dailyDraft !== null) {
                      const val = Math.max(0, Number(dailyDraft) || 0);
                      if (val !== state.dailyEssentialRate) {
                        updateNumbers({ dailyEssentialRate: val });
                      }
                      setDailyDraft(null);
                    }
                  }}
                  className="num mt-1 h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm font-semibold text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-ink-2">
                Protected Buffer
                <input
                  type="number"
                  value={bufferDraft ?? String(state.protectedBuffer)}
                  onChange={(e) => setBufferDraft(e.target.value)}
                  onBlur={() => {
                    if (bufferDraft !== null) {
                      const val = Math.max(0, Number(bufferDraft) || 0);
                      if (val !== state.protectedBuffer) {
                        updateNumbers({ protectedBuffer: val });
                      }
                      setBufferDraft(null);
                    }
                  }}
                  className="num mt-1 h-11 w-full rounded-lg border border-line bg-canvas px-3 text-sm font-semibold text-ink"
                />
              </label>
            </div>
          </div>

          {/* Bills */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2">
              Bills ({state.bills.length})
            </h3>
            {state.bills.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas/50 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-ink">{b.name}</div>
                  <div className="num text-ink-2">
                    {formatMoney(b.amount, state.currency)} · due {b.dueDate}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${b.name}`}
                  onClick={() => removeBill(b.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-ink-2 hover:bg-over-bg hover:text-over-fg"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="space-y-2 rounded-lg border border-line bg-canvas/40 p-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Bill name"
                  value={newBillName}
                  onChange={(e) => setNewBillName(e.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-xs text-ink"
                />
                <input
                  type="number"
                  placeholder="Amount"
                  value={newBillAmt}
                  onChange={(e) => setNewBillAmt(e.target.value)}
                  className="num h-10 w-24 rounded-lg border border-line bg-card px-3 text-xs text-ink"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="New bill due date"
                  value={newBillDate || addDays(today, 3)}
                  onChange={(e) => setNewBillDate(e.target.value)}
                  className="num h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 text-xs text-ink"
                />
                <label className="flex shrink-0 items-center gap-1.5 text-xs text-ink-2">
                  <input
                    type="checkbox"
                    checked={newBillEssential}
                    onChange={(e) => setNewBillEssential(e.target.checked)}
                    className="h-4 w-4 accent-[#141413]"
                  />
                  Essential
                </label>
                <button
                  type="button"
                  aria-label="Add bill"
                  onClick={() => {
                    const amt = Number(newBillAmt);
                    if (!newBillName.trim() || !(amt > 0)) return;
                    upsertBill({
                      id: `b${Date.now() % 10000}`,
                      name: newBillName.trim(),
                      amount: amt,
                      dueDate: newBillDate || addDays(today, 3),
                      status: "upcoming",
                      essential: newBillEssential,
                      recurring: true,
                    });
                    setNewBillName("");
                    setNewBillAmt("");
                    setNewBillDate("");
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-canvas"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Subscriptions */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2">
              Subscriptions ({state.subscriptions.length})
            </h3>
            {state.subscriptions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas/50 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-ink">{s.name}</div>
                  <div className="num text-ink-2">
                    {formatMoney(s.monthlyCost, state.currency)}/mo · {s.status}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${s.name}`}
                  onClick={() => removeSubscription(s.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-ink-2 hover:bg-over-bg hover:text-over-fg"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="space-y-2 rounded-lg border border-line bg-canvas/40 p-2.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Subscription"
                  value={newSubName}
                  onChange={(e) => setNewSubName(e.target.value)}
                  className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-xs text-ink"
                />
                <input
                  type="number"
                  placeholder="Monthly"
                  value={newSubAmt}
                  onChange={(e) => setNewSubAmt(e.target.value)}
                  className="num h-10 w-24 rounded-lg border border-line bg-card px-3 text-xs text-ink"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  aria-label="New subscription billing date"
                  value={newSubDate || addDays(today, 4)}
                  onChange={(e) => setNewSubDate(e.target.value)}
                  className="num h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-2.5 text-xs text-ink"
                />
                <button
                  type="button"
                  aria-label="Add subscription"
                  onClick={() => {
                    const amt = Number(newSubAmt);
                    if (!newSubName.trim() || !(amt > 0)) return;
                    upsertSubscription({
                      id: `s${Date.now() % 10000}`,
                      name: newSubName.trim(),
                      monthlyCost: amt,
                      billingDate: newSubDate || addDays(today, 4),
                      category: "other",
                      status: "active",
                    });
                    setNewSubName("");
                    setNewSubAmt("");
                    setNewSubDate("");
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-canvas"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Offsets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-2">
              Quick Offset Levers ({state.offsets.length})
            </h3>
            {state.offsets.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-line bg-canvas/50 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-ink">{o.label}</div>
                  <div className="num text-ink-2">
                    Saves {formatMoney(o.savingsAmount, state.currency)}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${o.label}`}
                  onClick={() => removeOffset(o.id)}
                  className="flex h-9 w-9 items-center justify-center rounded-md text-ink-2 hover:bg-over-bg hover:text-over-fg"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Saving idea"
                value={newOffName}
                onChange={(e) => setNewOffName(e.target.value)}
                className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
              />
              <input
                type="number"
                placeholder="Savings"
                value={newOffAmt}
                onChange={(e) => setNewOffAmt(e.target.value)}
                className="num h-10 w-24 rounded-lg border border-line bg-canvas px-3 text-xs text-ink"
              />
              <button
                type="button"
                aria-label="Add offset"
                onClick={() => {
                  const amt = Number(newOffAmt);
                  if (!newOffName.trim() || !(amt > 0)) return;
                  upsertOffset({
                    id: `o${Date.now() % 10000}`,
                    label: newOffName.trim(),
                    savingsAmount: amt,
                    active: false,
                  });
                  setNewOffName("");
                  setNewOffAmt("");
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink text-canvas"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
