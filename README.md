# HEADROOM

**Know what you can afford.**  
See what's actually safe to spend before payday — without digging through spreadsheets or arguing with a chatbot.

> Built for **Burn The Chat — OpenUI Buildathon** (Track 02: Application — *Slow Burn*)

---

## Why HEADROOM?

Most personal finance tools give you either a wall of charts from last month or a chat window that guesses math in prose. When you're standing in front of a \$280 purchase 9 days before payday, you don't want a conversation — you want one honest number and the exact levers to test if it fits.

**HEADROOM** is a zero-chat financial decision workspace:

- **OpenUI composes the screen.** Ask *"Can I safely buy \$280 headphones?"*, *"Payday is 3 days late, which bills can move?"*, or *"beli headphone 1,2 juta"* — the model streams OpenUI Lang that picks the exact interactive blocks for your question (price slider, offset toggles, payday delay stepper, movable bills, or subscription cut deck).
- **Local deterministic code owns every number.** Zero dollar or Rupiah amounts are ever sent to the model. Every total, daily allowance, status (`SAFE` / `TIGHT` / `OVER_LIMIT`), and verdict line comes from a pure local engine (`src/lib/headroomEngine.ts`) at 0 ms.
- **Built for real daily use.** Supports **USD & IDR**, protects against double-counting when marking bills paid, flags stale balances on return, and keeps your last composed screen working offline with live local math.
- **Signature `BurnEffect`.** Cross into `OVER_LIMIT` and the bottom edge of the verdict banner literally catches fire (60fps native HTML5 Canvas fire & jagged charred paper edge — settles calmly without replaying on slider drag, extinguishes into smoke when you recover, and respects `prefers-reduced-motion`).

---

## How OpenUI Works Here

```text
User intent ("Payday is 3 days late, can I still buy $280 headphones?")
  ├─► 0 ms local parseIntent() -> updates purchase & payday shift immediately
  └─► POST /api/compose (intent + amount-free summary)
        ├─► Server-generated system prompt from src/lib/library.spec.json
        │   (OpenUI Gateway with cloud: true for streaming error correction)
        ├─► Streams OpenUI Lang -> official <Renderer /> (@openuidev/react-lang)
        └─► AST + numeric-copy guard validates before committing to localStorage
```

- **13-component custom library** (`Stack`, `Columns`, plus 11 domain blocks in `src/lib/openuiLibrary.tsx`).
- **Server/client split:** `openuiSchemas.ts` is pure Zod v4; `library.spec.json` is generated via `npm run generate` (`openui generate`).
- **Anti-leak guard:** Any currency literal, percentage, multi-digit number, or digit inside `NextQuestionChips` is rejected server-side with a single automatic repair attempt.

---

## Quick Start

Requires **Node.js ≥ 20**.

```bash
npm install
cp .env.example .env.local
```

Add your API key to `.env.local`:

- **Recommended (OpenUI Gateway):** run `npx @openuidev/cli@latest generate-api-key` to set `THESYS_API_KEY` (enables `cloud: true` streaming error correction and free-tier models like `google/gemini-3.6-flash-free`).
- **Direct OpenAI-compatible provider:** leave `THESYS_API_KEY` blank and set `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL`.

Then run:

```bash
npm run generate   # regenerates src/lib/library.spec.json from src/lib/openuiLibrary.tsx
npm test           # runs 28 tests (121 deterministic assertions) via Vitest
npm run dev        # opens http://127.0.0.1:3000
```

### Offline Demo Prewarm Cache

Want the demo to survive flaky conference wifi? While online with the dev server running:

```bash
npm run prewarm    # populates public/prewarm-seed.json from real /api/compose calls
```

Then visit `http://127.0.0.1:3000/?prewarm=1` once to hydrate `localStorage`. All three core demo flows will replay cleanly even with the network off.

---

## Verification & Eval Evidence

- **Gate A — OpenUI Live Proof:** [docs/gate-a.log](docs/gate-a.log)
- **Gate B — Deterministic Engine:** `npm test` (28 tests / 121 assertions across engine, presets, rebasing, parser, and guards)
- **Gate C — Composition Eval (15 cases × 3 runs + 2 route tests):** [docs/gate-c.md](docs/gate-c.md) — **15/15 PASS**, 13 distinct fingerprints, 0 money literals, 0 over-5 block violations
- **Gate D & E — Resilience & 375px Mobile Audit:** [docs/gate-d.md](docs/gate-d.md)

---

## Known Limitations

1. Subscription charges are projected from the last confirmed balance date; a charge that happened after the snapshot is projected again until you re-confirm your balance (`BalanceCheck` prompts for this on return).
2. `owedAfterPayday` tracks bills you explicitly moved past payday; genuinely late external penalties aren't modelled.
3. Single currency per active state; switching presets clears the active purchase context by design so USD amounts are never reinterpreted as IDR.
4. Rate limiting (`12/min`, `80/hour` per IP) uses an in-memory sliding window — fine for a single-instance demo, not for multi-region production traffic.
5. No user accounts or server database: all financial data stays in `localStorage` on your device.
6. Deterministic verdict copy uses a finite table; unknown states fall back cleanly to the overview banner and live truth strip.
7. **Not financial advice.** Estimates from your own inputs. Not financial advice.
