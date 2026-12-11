"use client";

import React from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { PRESET_IDS, type PresetId } from "../../lib/presets.ts";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";

const PRESET_NAMES: Record<PresetId, string> = {
  tight_usd: "Tight Month (USD)",
  comfortable_usd: "Comfortable Buffer (USD)",
  idr_mode: "Rupiah Demo (IDR)",
};

export function AppHeader({ onOpenEdit }: { onOpenEdit: () => void }) {
  const presetId = useHeadroomStore((s) => s.state.presetId);
  const dirty = useHeadroomStore((s) => s.state.dirty);
  const loadPreset = useHeadroomStore((s) => s.loadPreset);

  const isSample = PRESET_IDS.includes(presetId as PresetId);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
        <div className="flex shrink-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-symbol.svg"
            alt=""
            width={24}
            height={24}
            className="h-6 w-6 shrink-0 rounded-md"
          />
          <span className="whitespace-nowrap text-sm font-extrabold tracking-[0.08em] text-ink sm:text-base">
            HEADROOM
          </span>
        </div>

        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <label htmlFor="preset-select" className="sr-only">
              Select sample preset
            </label>
            <div className="relative flex items-center">
              <select
                id="preset-select"
                value={isSample ? presetId : "custom"}
                onChange={(e) => {
                  if (e.target.value !== "custom") {
                    loadPreset(e.target.value as PresetId);
                  }
                }}
                className="h-9 max-w-[126px] appearance-none truncate rounded-lg border border-line bg-card py-0 pl-2.5 pr-7 text-xs font-medium leading-none text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:max-w-none sm:text-sm"
              >
                {!isSample && <option value="custom">My Ledger</option>}
                {PRESET_IDS.map((id) => (
                  <option key={id} value={id}>
                    {PRESET_NAMES[id]}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-ink-2"
              />
            </div>
            {isSample && !dirty && (
              <span className="hidden rounded-full bg-[#EFECE4] px-2.5 py-1 text-[11px] font-medium text-ink-2 sm:inline-block">
                Sample Data
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenEdit}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-card px-2.5 text-xs font-semibold text-ink transition-colors hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:px-3 sm:text-sm"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">Edit</span>
            <span className="hidden sm:inline">Edit Data</span>
          </button>
        </div>
      </div>
    </header>
  );
}
