"use client";

import React, { useEffect } from "react";
import {
  computeHeadroom,
  formatMoney,
  formatMoneyCompact,
  getStatusCopy,
  localToday,
} from "../../lib/headroomEngine.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";
import { useWorkspace } from "../WorkspaceContext.tsx";
import { BurnEffect } from "../shell/BurnEffect.tsx";

type VerdictFocus =
  | "purchase"
  | "bills"
  | "subscriptions"
  | "scenario"
  | "overview"
  | "out_of_scope";

const FOCUS_LABELS: Record<VerdictFocus, string> = {
  purchase: "Purchase check",
  bills: "Bills outlook",
  subscriptions: "Subscriptions check",
  scenario: "Payday delay scenario",
  overview: "Headroom overview",
  out_of_scope: "Outside HEADROOM scope",
};

export function VerdictBanner({ focus }: { focus: VerdictFocus }) {
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const { setBannerMounted, isMobile } = useWorkspace();

  useEffect(() => {
    setBannerMounted(true);
    return () => setBannerMounted(false);
  }, [setBannerMounted]);

  if (focus === "out_of_scope") {
    return (
      <section
        aria-live="polite"
        className="relative rounded-xl border border-line bg-card p-5"
      >
        <div className="mb-2 flex items-center gap-2">
          <span className="inline-flex items-center rounded-full bg-[#EFECE4] px-2.5 py-0.5 text-xs font-semibold tracking-wide text-ink-2">
            OUT OF SCOPE
          </span>
          <span className="text-xs text-ink-2">{FOCUS_LABELS[focus]}</span>
        </div>
        <h2 className="text-xl font-bold tracking-tight text-ink">
          HEADROOM only checks cashflow before payday.
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          Ask about a purchase, upcoming bills, subscriptions, or a delayed payday.
        </p>
      </section>
    );
  }

  const today = localToday();
  const result = computeHeadroom(state, today, paydayShiftDays);
  const baseCopy = getStatusCopy(state, result, isMobile);

  const fmt = (n: number) =>
    isMobile
      ? formatMoneyCompact(n, state.currency)
      : formatMoney(n, state.currency);

  const copy =
    result.statusReason === "safe"
      ? focus === "bills"
        ? {
            headline: "Your upcoming bills are covered.",
            detail: `${result.upcomingBills.length} bill${
              result.upcomingBills.length === 1 ? "" : "s"
            } before payday (${fmt(result.upcomingBillsTotal)}), leaving ${fmt(
              result.postPurchaseHeadroom
            )} free.`,
          }
        : focus === "subscriptions"
          ? {
              headline: "Subscriptions fit — here's what you can trim.",
              detail: `${fmt(result.upcomingSubsTotal)} charges before payday (${fmt(
                result.annualizedActiveSubs
              )}/yr active).`,
            }
          : focus === "scenario"
            ? {
                headline: "You still hold up with this delay.",
                detail: `${result.daysUntilPayday} days to effective payday, with ${fmt(
                  result.postPurchaseHeadroom
                )} free after essentials.`,
              }
            : baseCopy
      : baseCopy;

  const badgeStyles =
    result.status === "SAFE"
      ? "bg-safe-bg text-safe-fg"
      : result.status === "TIGHT"
        ? "bg-tight-bg text-tight-fg"
        : "bg-over-bg text-over-fg";

  const surfaceStyles =
    result.status === "SAFE"
      ? "border-[#CBE5D6] bg-[#F6FBF8]"
      : result.status === "TIGHT"
        ? "border-[#F3D99B] bg-[#FFFBEB]"
        : "border-[#F5C2C2] bg-[#FEF2F2]";

  const secondaryTint =
    result.status === "SAFE"
      ? "text-[#1E563B]"
      : result.status === "TIGHT"
        ? "text-[#854D0E]"
        : "text-[#7F1D1D]";

  const statusText =
    result.status === "SAFE"
      ? "SAFE"
      : result.status === "TIGHT"
        ? "TIGHT"
        : "OVER LIMIT";

  return (
    <section
      aria-live="polite"
      className={`relative overflow-hidden rounded-xl border p-5 transition-colors sm:p-6 ${
        result.status === "OVER_LIMIT" ? "pb-12 sm:pb-14" : "pb-6"
      } ${surfaceStyles}`}
    >
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tracking-wide ${badgeStyles}`}
          >
            {statusText}
          </span>
          <span className={`text-xs font-medium ${secondaryTint}`}>
            {FOCUS_LABELS[focus] ?? FOCUS_LABELS.overview}
          </span>
        </div>
        {result.balanceStale && (
          <span className="rounded-full border border-line bg-card px-2.5 py-0.5 text-xs font-medium text-ink-2">
            Balance unconfirmed
          </span>
        )}
      </div>

      <h2 className="relative z-10 mt-3 text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[28px] sm:leading-[1.15]">
        {copy.headline}
      </h2>
      <p className={`num relative z-10 mt-1.5 max-w-[65ch] text-sm sm:text-base ${secondaryTint}`}>
        {copy.detail}
      </p>

      <BurnEffect active={result.status === "OVER_LIMIT"} />
    </section>
  );
}
