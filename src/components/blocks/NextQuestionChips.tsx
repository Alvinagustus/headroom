"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { useWorkspace } from "../WorkspaceContext.tsx";

export function NextQuestionChips({ chips }: { chips: string[] }) {
  const { submitIntent } = useWorkspace();
  const safeChips = (chips ?? [])
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && !/\d/.test(c))
    .slice(0, 3);

  if (safeChips.length === 0) return null;

  return (
    <nav aria-label="Suggested follow-up questions" className="flex flex-wrap gap-2 pt-1">
      {safeChips.map((chip) => (
        <button
          key={chip}
          type="button"
          onClick={() => submitIntent(chip, { preserveContext: true })}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 sm:min-h-[38px]"
        >
          <span>{chip}</span>
          <ArrowUpRight className="h-3.5 w-3.5 text-ink-2" />
        </button>
      ))}
    </nav>
  );
}
