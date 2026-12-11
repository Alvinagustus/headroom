"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  addDays,
  computeHeadroom,
  localToday,
  nextChargeDate,
  type BillItem,
  type FinancialState,
  type OffsetLever,
  type PurchaseContext,
  type SubscriptionItem,
} from "../lib/headroomEngine.ts";
import type { ParsedPurchase } from "../lib/parseIntent.ts";
import { buildPreset, rebasePreset, type PresetId } from "../lib/presets.ts";
import { LIB_VERSION } from "../lib/openuiSchemas.ts";

export interface Snapshot {
  state: FinancialState;
  paydayShiftDays: number;
}

export function normalizeIntent(intent: string): string {
  return intent.trim().replace(/\s+/g, " ").toLowerCase();
}

export function computeSignature(
  state: FinancialState,
  paydayShiftDays = 0,
  today = localToday()
): string {
  const h = computeHeadroom(state, today, paydayShiftDays);
  return [
    LIB_VERSION,
    state.currency,
    state.presetId,
    h.status,
    state.activePurchase ? "purchase" : "none",
  ].join("|");
}

export function buildIntentCacheKey(intent: string, signature: string): string {
  return `${normalizeIntent(intent)}::${signature}`;
}

interface HeadroomStore {
  hydrated: boolean;
  state: FinancialState;
  paydayShiftDays: number;

  lastResponse: string | null;
  streamingResponse: string | null;
  lastIntent: string | null;
  composedSignature: string | null;
  responseLibraryVersion: string | null;
  composing: boolean;
  composeError: string | null;
  intentCache: Record<string, { response: string; signature: string }>;

  history: Snapshot[];
  lastUndoLabel: string | null;

  undo(): void;
  initClientState(): void;
  loadPreset(id: PresetId): void;
  applyIntent(parsed: { purchase?: ParsedPurchase; shift: number }): void;
  toggleOffset(id: string): void;
  toggleSubscriptionCut(id: string): void;
  markBillPaid(id: string, alreadyInBalance: boolean): void;
  moveBill(id: string, newDate: string): void;
  upsertBill(bill: BillItem): void;
  removeBill(id: string): void;
  upsertSubscription(sub: SubscriptionItem): void;
  removeSubscription(id: string): void;
  upsertOffset(offset: OffsetLever): void;
  removeOffset(id: string): void;
  updateNumbers(
    patch: Partial<
      Pick<
        FinancialState,
        "currentBalance" | "dailyEssentialRate" | "protectedBuffer" | "paydayDate"
      >
    >
  ): void;
  confirmBalance(amount: number): void;
  startNewCycle(nextPayday: string, newBalance: number): void;
  setActivePurchase(p?: PurchaseContext, recordHistory?: boolean): void;
  setPaydayShift(days: number, recordHistory?: boolean): void;
  setStreamingResponse(raw: string | null): void;
  commitResponse(response: string, signature: string, intent?: string): void;
  setComposing(b: boolean, error?: string | null): void;
  cacheIntent(intent: string, response: string, signature: string): void;
  seedIntentCache(entries: Record<string, { response: string; signature: string }>): void;
  markHydrated(): void;
}

const MAX_HISTORY = 20;

const PLACEHOLDER_STATE: FinancialState = {
  currency: "USD",
  paydayDate: "2026-01-10",
  currentBalance: 0,
  balanceConfirmedOn: "2026-01-01",
  dailyEssentialRate: 0,
  protectedBuffer: 0,
  bills: [],
  subscriptions: [],
  offsets: [],
  presetId: "uninitialized",
  presetLabel: "Loading…",
};

function pushSnapshot(
  current: HeadroomStore
): Snapshot[] {
  const snap: Snapshot = structuredClone({
    state: current.state,
    paydayShiftDays: current.paydayShiftDays,
  });
  const next = [...current.history, snap];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export const useHeadroomStore = create<HeadroomStore>()(
  persist(
    (set, get) => ({
      hydrated: false,
      state: PLACEHOLDER_STATE,
      paydayShiftDays: 0,

      lastResponse: null,
      streamingResponse: null,
      lastIntent: null,
      composedSignature: null,
      responseLibraryVersion: null,
      composing: false,
      composeError: null,
      intentCache: {},

      history: [],
      lastUndoLabel: null,

      markHydrated: () => set({ hydrated: true }),

      initClientState: () => {
        const cur = get();
        const today = localToday();
        if (cur.state.presetId === "uninitialized") {
          set({
            state: buildPreset("tight_usd", today),
            paydayShiftDays: 0,
            hydrated: true,
          });
          return;
        }
        const rebased = rebasePreset(cur.state, today);
        set({ state: rebased, hydrated: true });
      },

      undo: () => {
        const cur = get();
        if (cur.history.length === 0) return;
        const prev = cur.history[cur.history.length - 1];
        set({
          state: prev.state,
          paydayShiftDays: prev.paydayShiftDays,
          history: cur.history.slice(0, -1),
          lastUndoLabel: null,
        });
      },

      loadPreset: (id) => {
        const today = localToday();
        set({
          state: buildPreset(id, today),
          paydayShiftDays: 0,
          lastResponse: null,
          streamingResponse: null,
          lastIntent: null,
          composedSignature: null,
          composeError: null,
          history: [],
          lastUndoLabel: null,
        });
      },

      applyIntent: ({ purchase, shift }) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            activePurchase: purchase,
          },
          paydayShiftDays: shift,
          // Do not spam floating UndoToast on normal search queries (TruthStrip Undo remains available)
          lastUndoLabel: null,
        });
      },

      toggleOffset: (id) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            offsets: cur.state.offsets.map((o) =>
              o.id === id ? { ...o, active: !o.active } : o
            ),
          },
          lastUndoLabel: "Toggled offset",
        });
      },

      toggleSubscriptionCut: (id) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            subscriptions: cur.state.subscriptions.map((s) =>
              s.id === id
                ? {
                    ...s,
                    status: s.status === "active" ? "marked_cut" : "active",
                  }
                : s
            ),
          },
          lastUndoLabel: "Updated subscription",
        });
      },

      markBillPaid: (id, alreadyInBalance) => {
        const cur = get();
        const bill = cur.state.bills.find((b) => b.id === id);
        if (!bill || bill.status === "paid") return;
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            currentBalance: alreadyInBalance
              ? cur.state.currentBalance
              : Math.round((cur.state.currentBalance - bill.amount) * 100) / 100,
            bills: cur.state.bills.map((b) =>
              b.id === id ? { ...b, status: "paid" } : b
            ),
          },
          lastUndoLabel: `Marked ${bill.name} paid`,
        });
      },

      moveBill: (id, newDate) => {
        const cur = get();
        const bill = cur.state.bills.find((b) => b.id === id);
        if (!bill) return;
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            bills: cur.state.bills.map((b) =>
              b.id === id
                ? {
                    ...b,
                    originalDueDate: b.originalDueDate ?? b.dueDate,
                    dueDate: newDate,
                  }
                : b
            ),
          },
          lastUndoLabel: `Moved ${bill.name}`,
        });
      },

      upsertBill: (bill) => {
        const cur = get();
        const exists = cur.state.bills.some((b) => b.id === bill.id);
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            bills: exists
              ? cur.state.bills.map((b) => (b.id === bill.id ? bill : b))
              : [...cur.state.bills, bill],
          },
          lastUndoLabel: exists ? "Updated bill" : "Added bill",
        });
      },

      removeBill: (id) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            bills: cur.state.bills.filter((b) => b.id !== id),
          },
          lastUndoLabel: "Removed bill",
        });
      },

      upsertSubscription: (sub) => {
        const cur = get();
        const exists = cur.state.subscriptions.some((s) => s.id === sub.id);
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            subscriptions: exists
              ? cur.state.subscriptions.map((s) => (s.id === sub.id ? sub : s))
              : [...cur.state.subscriptions, sub],
          },
          lastUndoLabel: exists ? "Updated subscription" : "Added subscription",
        });
      },

      removeSubscription: (id) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            subscriptions: cur.state.subscriptions.filter((s) => s.id !== id),
          },
          lastUndoLabel: "Removed subscription",
        });
      },

      upsertOffset: (offset) => {
        const cur = get();
        const exists = cur.state.offsets.some((o) => o.id === offset.id);
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            offsets: exists
              ? cur.state.offsets.map((o) => (o.id === offset.id ? offset : o))
              : [...cur.state.offsets, offset],
          },
          lastUndoLabel: exists ? "Updated offset" : "Added offset",
        });
      },

      removeOffset: (id) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            dirty: true,
            offsets: cur.state.offsets.filter((o) => o.id !== id),
          },
          lastUndoLabel: "Removed offset",
        });
      },

      updateNumbers: (patch) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            ...patch,
            dirty: true,
          },
          lastUndoLabel: "Updated ledger",
        });
      },

      confirmBalance: (amount) => {
        const cur = get();
        set({
          history: pushSnapshot(cur),
          state: {
            ...cur.state,
            currentBalance: amount,
            balanceConfirmedOn: localToday(),
            dirty: true,
          },
          lastUndoLabel: "Confirmed balance",
        });
      },

      startNewCycle: (nextPayday, newBalance) => {
        const cur = get();
        const today = localToday();
        const tomorrow = addDays(today, 1);
        set({
          history: pushSnapshot(cur),
          paydayShiftDays: 0,
          state: {
            ...cur.state,
            presetId: "custom",
            presetLabel: "My Ledger",
            dirty: true,
            currentBalance: newBalance,
            balanceConfirmedOn: today,
            paydayDate: nextPayday,
            activePurchase: undefined,
            bills: cur.state.bills.map((b) =>
              b.recurring
                ? {
                    ...b,
                    status: "upcoming" as const,
                    dueDate: nextChargeDate(b.originalDueDate ?? b.dueDate, tomorrow),
                    originalDueDate: undefined,
                  }
                : b
            ),
            offsets: cur.state.offsets.map((o) => ({ ...o, active: false })),
          },
          lastUndoLabel: "Started new pay cycle",
        });
      },

      setActivePurchase: (p, recordHistory = true) => {
        const cur = get();
        set({
          ...(recordHistory ? { history: pushSnapshot(cur) } : {}),
          state: {
            ...cur.state,
            activePurchase: p,
          },
          ...(recordHistory
            ? { lastUndoLabel: p ? `Set purchase (${p.label})` : "Cleared purchase" }
            : {}),
        });
      },

      setPaydayShift: (days, recordHistory = true) => {
        const cur = get();
        const clamped = Math.min(14, Math.max(0, Math.round(days)));
        set({
          ...(recordHistory ? { history: pushSnapshot(cur) } : {}),
          paydayShiftDays: clamped,
          ...(recordHistory
            ? { lastUndoLabel: clamped > 0 ? `Payday +${clamped}d` : "Reset payday shift" }
            : {}),
        });
      },

      setStreamingResponse: (raw) => set({ streamingResponse: raw }),

      commitResponse: (response, signature, intent) =>
        set((cur) => ({
          lastResponse: response,
          streamingResponse: null,
          lastIntent: intent ?? cur.lastIntent,
          composedSignature: signature,
          responseLibraryVersion: LIB_VERSION,
          composing: false,
          composeError: null,
        })),

      setComposing: (b, error = null) =>
        set((cur) => ({
          composing: b,
          composeError: error,
          streamingResponse: b ? cur.streamingResponse : null,
        })),

      cacheIntent: (intent, response, signature) =>
        set((cur) => ({
          intentCache: {
            ...cur.intentCache,
            [buildIntentCacheKey(intent, signature)]: { response, signature },
          },
        })),

      seedIntentCache: (entries) =>
        set((cur) => ({
          intentCache: {
            ...cur.intentCache,
            ...entries,
          },
        })),
    }),
    {
      name: "headroom-storage-v2",
      version: 2,
      migrate: (persisted, version) => {
        if (version < 2 || !persisted || typeof persisted !== "object") {
          return {
            state: PLACEHOLDER_STATE,
            paydayShiftDays: 0,
            lastResponse: null,
            lastIntent: null,
            composedSignature: null,
            responseLibraryVersion: null,
            intentCache: {},
          };
        }
        return persisted as {
          state: FinancialState;
          paydayShiftDays: number;
          lastResponse: string | null;
          lastIntent: string | null;
          composedSignature: string | null;
          responseLibraryVersion: string | null;
          intentCache: Record<string, { response: string; signature: string }>;
        };
      },
      partialize: (s) => ({
        state: s.state,
        paydayShiftDays: s.paydayShiftDays,
        lastResponse: s.lastResponse,
        lastIntent: s.lastIntent,
        composedSignature: s.composedSignature,
        responseLibraryVersion: s.responseLibraryVersion,
        intentCache: s.intentCache,
      }),
      onRehydrateStorage: () => (state) => {
        state?.initClientState();
      },
    }
  )
);
