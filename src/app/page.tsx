"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Renderer } from "@openuidev/react-lang";
import { AlertTriangle, RefreshCw, Sparkles } from "lucide-react";
import { computeHeadroom, localToday } from "../lib/headroomEngine.ts";
import { parsePaydayShift, parsePurchase } from "../lib/parseIntent.ts";
import { LIB_VERSION } from "../lib/openuiSchemas.ts";
import { library } from "../lib/openuiLibrary.tsx";
import {
  buildIntentCacheKey,
  computeSignature,
  useHeadroomStore,
} from "../store/useHeadroomStore.ts";
import { WorkspaceProvider } from "../components/WorkspaceContext.tsx";
import { AppHeader } from "../components/shell/AppHeader.tsx";
import { IntentBar } from "../components/shell/IntentBar.tsx";
import { TruthStrip } from "../components/shell/TruthStrip.tsx";
import { ContextChips } from "../components/shell/ContextChips.tsx";
import { BalanceCheck } from "../components/shell/BalanceCheck.tsx";
import { EditDataDrawer } from "../components/shell/EditDataDrawer.tsx";
import { UndoToast } from "../components/shell/UndoToast.tsx";
import { CanvasErrorBoundary } from "../components/shell/CanvasErrorBoundary.tsx";

const STARTER_INTENTS_USD = [
  "Can I safely buy $280 headphones?",
  "Payday is 3 days late. Can I still buy $280 headphones, and which bills can move?",
  "Which subscriptions am I wasting?",
  "Why is my headroom so low?",
];

const STARTER_INTENTS_IDR = [
  "beli headphone 1,2 juta",
  "Gaji mundur 3 hari, tagihan mana yang bisa digeser?",
  "Langganan mana yang paling boros?",
  "Berapa batas belanja per hari sampai gajian?",
];

export default function HeadroomPage() {
  const hydrated = useHeadroomStore((s) => s.hydrated);
  const state = useHeadroomStore((s) => s.state);
  const paydayShiftDays = useHeadroomStore((s) => s.paydayShiftDays);
  const lastResponse = useHeadroomStore((s) => s.lastResponse);
  const streamingResponse = useHeadroomStore((s) => s.streamingResponse);
  const lastIntent = useHeadroomStore((s) => s.lastIntent);
  const composedSignature = useHeadroomStore((s) => s.composedSignature);
  const responseLibraryVersion = useHeadroomStore((s) => s.responseLibraryVersion);
  const composing = useHeadroomStore((s) => s.composing);
  const composeError = useHeadroomStore((s) => s.composeError);

  const initClientState = useHeadroomStore((s) => s.initClientState);
  const applyIntent = useHeadroomStore((s) => s.applyIntent);
  const setStreamingResponse = useHeadroomStore((s) => s.setStreamingResponse);
  const commitResponse = useHeadroomStore((s) => s.commitResponse);
  const setComposing = useHeadroomStore((s) => s.setComposing);
  const cacheIntent = useHeadroomStore((s) => s.cacheIntent);
  const seedIntentCache = useHeadroomStore((s) => s.seedIntentCache);

  const [input, setInput] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [prewarmStatus, setPrewarmStatus] = useState<string | null>(null);
  const [currencyHint, setCurrencyHint] = useState<"USD" | "IDR" | null>(null);
  const loadPreset = useHeadroomStore((s) => s.loadPreset);
  const abortRef = useRef<AbortController | null>(null);
  const reportedErrorsRef = useRef<Set<string>>(new Set());

  // Ensure client initialization runs even if persist had no stored payload
  useEffect(() => {
    if (!hydrated) {
      initClientState();
    }
  }, [hydrated, initClientState]);

  // Optional ?prewarm=1 loads prewarm-seed.json into localStorage intentCache
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("prewarm") !== "1") return;

    fetch("/prewarm-seed.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((seed) => {
        if (seed && typeof seed === "object") {
          seedIntentCache(seed);
          setPrewarmStatus("Demo cache prewarmed for offline replay.");
          setTimeout(() => setPrewarmStatus(null), 4000);
        }
      })
      .catch(() => {});
  }, [hydrated, seedIntentCache]);

  const submitIntent = useCallback(
    async (rawIntent: string, opts?: { preserveContext?: boolean }) => {
      const intent = rawIntent.trim();
      if (intent.length < 3) return;
      setInput(intent);

      // 1. Abort any in-flight compose
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      // 2. Local 0ms parse & apply
      const storeBefore = useHeadroomStore.getState();
      const parsedPurchase = parsePurchase(intent, storeBefore.state.currency);
      const otherCurrency = storeBefore.state.currency === "USD" ? "IDR" : "USD";
      const otherParsed = !parsedPurchase
        ? parsePurchase(intent, otherCurrency)
        : undefined;
      setCurrencyHint(otherParsed ? otherCurrency : null);
      const parsedShift = parsePaydayShift(intent);

      if (opts?.preserveContext) {
        applyIntent({
          purchase: parsedPurchase ?? storeBefore.state.activePurchase,
          shift: parsedShift > 0 ? parsedShift : storeBefore.paydayShiftDays,
        });
      } else {
        applyIntent({
          purchase: parsedPurchase,
          shift: parsedShift,
        });
      }

      // 3. Recompute signature & check cache
      const fresh = useHeadroomStore.getState();
      const today = localToday();
      const sig = computeSignature(fresh.state, fresh.paydayShiftDays, today);
      const cacheKey = buildIntentCacheKey(intent, sig);
      const cached = fresh.intentCache[cacheKey];

      if (cached && cached.signature === sig) {
        commitResponse(cached.response, sig, intent);
        return;
      }

      // 4. Stream from /api/compose
      const h = computeHeadroom(fresh.state, today, fresh.paydayShiftDays);
      setComposing(true, null);
      setStreamingResponse(null);

      try {
        const res = await fetch("/api/compose", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            intent,
            requestId: `req_${Date.now()}`,
            summary: {
              currency: fresh.state.currency,
              daysUntilPayday: h.daysUntilPayday,
              status: h.status,
              presetId: fresh.state.presetId,
              hasPurchase: Boolean(fresh.state.activePurchase),
              hasDelay: fresh.paydayShiftDays > 0,
              bills: fresh.state.bills.map((b) => ({
                id: b.id,
                name: b.name,
                essential: b.essential,
              })),
              subscriptions: fresh.state.subscriptions.map((s) => ({
                id: s.id,
                name: s.name,
                lastUsedNote: s.lastUsedNote,
              })),
            },
          }),
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          setComposing(
            false,
            errJson.message || `Compose failed (HTTP ${res.status}).`
          );
          return;
        }

        if (!res.body) {
          setComposing(false, "Empty stream from server.");
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let accText = "";
        let committed = false;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const block of events) {
            const lines = block.split("\n");
            let eventType = "message";
            let dataStr = "";
            for (const line of lines) {
              if (line.startsWith("event:")) eventType = line.slice(6).trim();
              if (line.startsWith("data:")) dataStr += line.slice(5).trim();
            }
            if (!dataStr) continue;

            try {
              const payload = JSON.parse(dataStr);
              if (eventType === "delta" && typeof payload.text === "string") {
                accText += payload.text;
                setStreamingResponse(accText);
              } else if (eventType === "done" && payload.ok) {
                const finalLang =
                  typeof payload.lang === "string" ? payload.lang : accText;
                const finalSig =
                  typeof payload.signature === "string" ? payload.signature : sig;
                commitResponse(finalLang, finalSig, intent);
                cacheIntent(intent, finalLang, finalSig);
                committed = true;
              } else if (eventType === "error") {
                setComposing(
                  false,
                  payload.message || "Could not compose a valid screen."
                );
                return;
              }
            } catch {
              // Ignore malformed SSE fragment
            }
          }
        }

        if (!committed) {
          setComposing(false, "Stream ended before completion.");
        }
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setComposing(
          false,
          "Network offline or unreachable — showing your last screen with live local numbers."
        );
      }
    },
    [
      applyIntent,
      cacheIntent,
      commitResponse,
      setComposing,
      setStreamingResponse,
    ]
  );

  // Post-hydration guard so SSR never touches localToday()
  if (!hydrated || state.presetId === "uninitialized") {
    return (
      <div className="min-h-screen bg-canvas">
        <div className="h-14 border-b border-line bg-canvas" />
        <main className="mx-auto max-w-5xl space-y-4 px-4 py-6 sm:px-6">
          <div className="h-12 animate-pulse rounded-xl bg-[#EAE7DF]" />
          <div className="h-20 animate-pulse rounded-xl bg-[#EAE7DF]" />
          <div className="h-64 animate-pulse rounded-xl bg-[#EAE7DF]" />
        </main>
      </div>
    );
  }

  const currentSignature = computeSignature(state, paydayShiftDays, localToday());
  const isStaleScreen =
    Boolean(lastResponse) &&
    (currentSignature !== composedSignature ||
      responseLibraryVersion !== LIB_VERSION);

  const activeResponse =
    composing && streamingResponse ? streamingResponse : lastResponse;

  const starters =
    state.currency === "IDR" ? STARTER_INTENTS_IDR : STARTER_INTENTS_USD;

  return (
    <WorkspaceProvider
      submitIntent={submitIntent}
      openEditDrawer={() => setDrawerOpen(true)}
    >
      <div className="flex min-h-screen flex-col bg-canvas">
        <AppHeader onOpenEdit={() => setDrawerOpen(true)} />

        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 pb-10 pt-5 sm:gap-6 sm:px-6 sm:pt-7">
          {/* Hero headline (compact when a screen is composed) */}
          {!activeResponse && (
            <div className="pt-1">
              <h1 className="text-2xl font-extrabold tracking-[-0.025em] text-ink sm:text-[32px] sm:leading-[1.15]">
                KNOW WHAT YOU CAN AFFORD.
              </h1>
              <p className="mt-1.5 max-w-[65ch] text-sm text-ink-2 sm:text-base">
                See what&apos;s actually safe to spend before payday.
              </p>
            </div>
          )}

          {/* Tightly grouped query unit: IntentBar + active ContextChips */}
          <div className="space-y-2.5">
            <IntentBar
              value={input}
              onChange={setInput}
              onSubmit={(intent) => void submitIntent(intent)}
              composing={composing}
              currency={state.currency}
            />
            <ContextChips />
          </div>

          {/* Live financial baseline group */}
          <div className="space-y-3">
            <BalanceCheck onOpenEdit={() => setDrawerOpen(true)} />
            <TruthStrip />
          </div>

          {prewarmStatus && (
            <div className="rounded-lg border border-[#CBE5D6] bg-safe-bg px-3.5 py-2 text-xs font-medium text-safe-fg">
              {prewarmStatus}
            </div>
          )}

          {currencyHint && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3D99B] bg-[#FFFBEB] px-4 py-2.5 text-xs text-ink">
              <span>
                Detected a <strong>{currencyHint}</strong> amount while in{" "}
                <strong>{state.currency}</strong> mode.
              </span>
              <button
                type="button"
                onClick={() => {
                  const targetPreset =
                    currencyHint === "IDR" ? "idr_mode" : "tight_usd";
                  loadPreset(targetPreset);
                  setCurrencyHint(null);
                  setTimeout(() => void submitIntent(input), 0);
                }}
                className="min-h-[34px] rounded-lg bg-ink px-3 text-xs font-semibold text-canvas hover:opacity-90"
              >
                Switch to {currencyHint} &amp; re-check
              </button>
            </div>
          )}

          {/* Error banner + Rebuild screen pill */}
          {(composeError || isStaleScreen) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-card px-4 py-2.5 text-xs">
              <div className="flex items-center gap-2 text-ink-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-tight-fg" />
                <span>
                  {composeError ??
                    "Your financial state changed. Numbers above are live; rebuild layout if needed."}
                </span>
              </div>
              <button
                type="button"
                disabled={composing}
                onClick={() =>
                  void submitIntent(
                    lastIntent || input || "What's my headroom before payday?",
                    { preserveContext: true }
                  )
                }
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-semibold text-canvas hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Rebuild screen
              </button>
            </div>
          )}

          {/* OpenUI Dynamic Workspace Canvas */}
          <div className="min-h-[320px]">
            {composing && !streamingResponse && !lastResponse ? (
              <div className="space-y-4" aria-label="Composing workspace">
                <div className="h-28 animate-pulse rounded-xl border border-line bg-card" />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="h-48 animate-pulse rounded-xl border border-line bg-card" />
                  <div className="h-48 animate-pulse rounded-xl border border-line bg-card" />
                </div>
              </div>
            ) : activeResponse ? (
              <div className="openui-canvas">
                <CanvasErrorBoundary resetKey={activeResponse}>
                  <Renderer
                    response={activeResponse}
                    library={library}
                    isStreaming={composing}
                    onError={(errs) => {
                      const key = JSON.stringify(errs);
                      if (!reportedErrorsRef.current.has(key)) {
                        reportedErrorsRef.current.add(key);
                        console.warn("[HEADROOM OpenUI Renderer]", errs);
                      }
                    }}
                  />
                </CanvasErrorBoundary>
              </div>
            ) : (
              <section className="rounded-xl border border-line bg-card p-5 sm:p-6">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-ink-2" aria-hidden="true" />
                  <h2 className="text-base font-bold tracking-tight text-ink">
                    Check a decision before payday
                  </h2>
                </div>
                <p className="mt-1.5 max-w-[65ch] text-sm text-ink-2">
                  OpenUI composes the exact controls for your question — zero chat bubbles, instant local math.
                </p>
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {starters.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void submitIntent(q)}
                      className="min-h-[44px] max-w-full whitespace-normal break-words rounded-xl border border-line bg-canvas px-4 py-2 text-left text-xs font-medium text-ink transition-colors hover:border-ink/40 hover:bg-[#EFECE4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:text-sm"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </main>

        <footer className="mt-8 border-t border-line py-4 text-center text-xs text-ink-2">
          Estimates from your own inputs. Not financial advice.
        </footer>

        <EditDataDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
        <UndoToast />
      </div>
    </WorkspaceProvider>
  );
}
