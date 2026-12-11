"use client";

import React from "react";
import { Loader2, Search, X } from "lucide-react";

export function IntentBar({
  value,
  onChange,
  onSubmit,
  composing,
  currency,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (intent: string) => void;
  composing: boolean;
  currency: "USD" | "IDR";
}) {
  const placeholder =
    currency === "IDR"
      ? 'Tanya keputusanmu, mis. "beli headphone 1,2 juta" atau "gajian telat 3 hari"'
      : 'Ask a cashflow decision, e.g. "Can I safely buy $280 headphones?"';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (trimmed.length >= 3) {
      onSubmit(trimmed);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full" role="search">
      <div className="flex h-12 items-center gap-2 rounded-xl border border-line bg-card pl-3.5 pr-1.5 transition-colors focus-within:border-ink/60">
        <Search className="h-4 w-4 shrink-0 text-ink-2" aria-hidden="true" />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onChange("");
          }}
          placeholder={placeholder}
          aria-label="Ask HEADROOM a financial decision"
          maxLength={240}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-2/70 focus:outline-none sm:text-[15px]"
        />
        {value.length > 0 && (
          <button
            type="button"
            aria-label="Clear input"
            onClick={() => onChange("")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="submit"
          disabled={value.trim().length < 3}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-ink px-4 text-xs font-semibold text-canvas transition-opacity hover:opacity-90 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 sm:text-sm"
        >
          {composing ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Composing</span>
            </>
          ) : (
            <span>Ask</span>
          )}
        </button>
      </div>
    </form>
  );
}
