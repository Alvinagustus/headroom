"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useHeadroomStore } from "../../store/useHeadroomStore.ts";

export function UndoToast() {
  const historyLen = useHeadroomStore((s) => s.history.length);
  const lastUndoLabel = useHeadroomStore((s) => s.lastUndoLabel);
  const undo = useHeadroomStore((s) => s.undo);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (historyLen > 0 && lastUndoLabel) {
      setVisible(true);
      const t = setTimeout(() => setVisible(false), 5000);
      return () => clearTimeout(t);
    }
    setVisible(false);
  }, [historyLen, lastUndoLabel]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo]);

  if (!visible || historyLen === 0 || !lastUndoLabel) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-40 flex items-center gap-3 rounded-xl border border-line bg-ink px-4 py-2.5 text-xs font-medium text-canvas shadow-lg"
    >
      <span>{lastUndoLabel}</span>
      <button
        type="button"
        onClick={undo}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-md bg-canvas/15 px-2.5 font-semibold text-canvas hover:bg-canvas/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-canvas"
      >
        <RotateCcw className="h-3 w-3" />
        Undo
      </button>
    </div>
  );
}
