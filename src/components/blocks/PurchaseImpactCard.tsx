"use client";

import React from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function PurchaseImpactCard({
  allowPriceSlider = true,
}: {
  allowPriceSlider?: boolean;
}) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const setActivePurchase = useHeadroomStore((s) => s.setActivePurchase);
  const { submitIntent, isMobile } = useWorkspace();

  const today = localToday();
  const res = computeHeadroom(state, today, paydayShiftDays);
  const fmt = (n: number, showSign = false) =>
    isMobile ? formatMoneyCompact(n, state.currency) : formatMoney(n, state.currency, showSign);

  const purchase = state.activePurchase;

  if (!purchase) {
    const exampleIntent =
      state.currency === "IDR"
        ? "beli headphone 1,2 juta"
        : "Can I safely buy $280 headphones?";
    return (
      <section className="min-w-0 rounded-xl border border-line bg-card p-5">
        <h3 className="text-sm font-semibold text-ink">Purchase Impact</h3>
        <p className="mt-1 text-sm text-ink-2">No purchase set right now.</p>
        <button
          type="button"
          onClick={() => submitIntent(exampleIntent)}
          className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-line bg-canvas px-3.5 text-xs font-medium text-ink hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
        >
          <Sparkles className="h-3.5 w-3.5 text-ink-2" />
          Try &ldquo;{exampleIntent}&rdquo;
        </button>
      </section>
    );
  }

  const step = state.currency === "IDR" ? 50_000 : 10;
  const safeMax = Math.max(0, res.adjustedHeadroom);
  const sliderMax = Math.max(
    step * 10,
    Math.ceil(state.currentBalance / step) * step
  );
  const clampedValue = Math.min(sliderMax, Math.max(step, purchase.amount));
  const safeTickPct = Math.min(100, Math.max(0, (safeMax / sliderMax) * 100));
  const currentPct = Math.min(100, Math.max(0, (clampedValue / sliderMax) * 100));
  const overStartPct = Math.min(safeTickPct, currentPct);
  const overWidthPct = Math.max(0, currentPct - safeTickPct);

  const afterColor =
    res.status === "SAFE"
      ? "text-safe-fg"
      : res.status === "TIGHT"
        ? "text-tight-fg"
        : "text-over-fg";

  return (
    <section className="min-w-0 rounded-xl border border-line bg-card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="num min-w-0 truncate text-lg font-bold tracking-tight text-ink">
          {fmt(purchase.amount)} {purchase.label}
        </h3>
        <span className="num shrink-0 rounded-full border border-line bg-canvas px-2.5 py-1 text-xs font-semibold text-ink-2">
          Safe max {fmt(safeMax)}
        </span>
      </div>

      {allowPriceSlider && (
        <div className="mt-5">
          <div className="relative flex h-6 items-center">
            {/* Base neutral ledger track */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full bg-[#E5E3DC]"
            />
            {/* Over-limit crimson segment between safeMax and current slider position */}
            {overWidthPct > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-[6px] -translate-y-1/2 rounded-r-full bg-over-fg"
                style={{ left: `${overStartPct}%`, width: `${overWidthPct}%` }}
              />
            )}
            {/* Safe threshold visual tick */}
            <div
              className="pointer-events-none absolute top-0.5 z-10 h-5 w-0.5 rounded-full bg-ink/70"
              style={{ left: `${safeTickPct}%` }}
              title={`Safe ceiling: ${fmt(safeMax)}`}
            />
            <input
              type="range"
              aria-label={`Adjust ${purchase.label} price`}
              min={step}
              max={sliderMax}
              step={step}
              value={clampedValue}
              onChange={(e) =>
                setActivePurchase(
                  {
                    label: purchase.label,
                    amount: Math.min(sliderMax, Number(e.target.value)),
                  },
                  false
                )
              }
              className="ledger-range ledger-range-transparent relative z-20 w-full"
            />
          </div>
          <div className="num mt-1 flex justify-between text-[11px] text-ink-2">
            <span>{fmt(step)}</span>
            <span>Drag to test price (0 ms)</span>
            <span>Max {fmt(sliderMax)}</span>
          </div>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 rounded-lg bg-canvas px-3.5 py-2.5">
        <div>
          <div className="text-[11px] text-ink-2">Headroom before</div>
          <div className="num text-base font-bold text-ink">
            {fmt(res.adjustedHeadroom, true)}
          </div>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-ink-2" />
        <div className="text-right">
          <div className="text-[11px] text-ink-2">Headroom after</div>
          <div className={`num text-base font-bold ${afterColor}`}>
            {fmt(res.postPurchaseHeadroom, true)}
          </div>
        </div>
      </div>
    </section>
  );
}
