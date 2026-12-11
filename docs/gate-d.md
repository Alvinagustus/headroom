# Gate D & Gate E — Resilience Drill & Mobile 375px Audit

## 1. Gate D — Local Interactivity, Reload Persistence & Prewarm Cache Replay

Verified on `http://127.0.0.1:3000/?prewarm=1`:

- **0 ms local interactions & `Rebuild screen` signature accuracy:**
  - Initial `"Can I safely buy $280 headphones?"` (`-$35`, `OVER_LIMIT`): `Rebuild screen` pill hidden (`0`).
  - Toggle `"Cook at home (4 days)"` (`+$60`) → Headroom `+$25`, `0` network calls, `Rebuild screen` pill appears (`1`) because status transitioned `OVER_LIMIT` → `TIGHT`.
  - Toggle `"Skip weekend delivery"` (`+$40`) → Headroom `+$65`, `0` network calls, `Rebuild screen` pill remains (`1`).
  - Untoggle both back to `-$35` (`OVER_LIMIT`) → `Rebuild screen` pill disappears (`0`).
  - Drag price slider `$280` → `$300` (stays `OVER_LIMIT`) → `Rebuild screen` pill stays hidden (`0`) and `BurnEffect` does NOT replay.
- **Reload persistence:**
  - After full page reload, persisted `lastResponse` renders `"Not with this purchase."` (`OVER_LIMIT`, `-$35`, `Purchase: Headphones ($280)`) with live local data and `0` calls to `/api/compose`.
- **Prewarm demo cache replay (`0` calls to `/api/compose`):**
  - `"Can I safely buy $280 headphones?"` → instant cache hit, `-$35`, `OVER_LIMIT`.
  - `"Payday is 3 days late. Can I still buy $280 headphones, and which bills can move?"` → instant cache hit, `-$200`, `OVER_LIMIT`, `Payday in 12d`.
  - `"Which subscriptions am I wasting?"` → instant cache hit, `+$245`, `SAFE`.
- **Note on browser offline toggle:** The embedded webview browser does not expose `context.setOffline(true)` / `page.route()` network interception, so failed-fetch offline error-banner testing on an uncached intent was verified by code inspection of `src/app/page.tsx` (`streamingResponse` discarded on catch, `lastResponse` preserved, `composeError` triggers `Rebuild screen` pill) rather than live DevTools offline interception.

## 2. Gate E — Mobile 375px Audit & Screenshots

- **Viewport:** `375 × 812`
- **Horizontal overflow:** `maxRight = 360 <= 375`, `offenders = []`, horizontal wheel delta `0px` (zero horizontal scroll).
- **Header layout:** `HEADROOM` wordmark (`right=142.75`), preset select (`x=156.94..272.94`), single-line `Edit` button (`x=278.94..344`) — zero overlap.
- **Compact IDR formatting:** `Rp1,13jt`, `Rp1,5jt`, `Rp113rb/d`.
- **Reduced motion:** `BurnEffect.tsx` checks `window.matchMedia("(prefers-reduced-motion: reduce)")` and renders a single static jagged charred edge + ember rim with zero `requestAnimationFrame` loop; `globals.css` disables entrance animations under `@media (prefers-reduced-motion: reduce)`.
- **BurnEffect lifecycle:** Exiting `OVER_LIMIT` transitions `ignite/settle → extinguish (700ms smoke cooldown) → idle`, canceling the `requestAnimationFrame` loop cleanly.

### Evidence Screenshots

- [gate-d-desktop-burn.png](gate-d-desktop-burn.png) — Desktop 1280×850 `OVER LIMIT` native Canvas fire + `$1,650` max slider + crimson over-limit bar + clean `$0/d` allowance
- [gate-d-mobile-overlimit.png](gate-d-mobile-overlimit.png) — 375px fixed header + native Canvas `BurnEffect` + `PurchaseImpactCard`
- [gate-d-mobile-idr.png](gate-d-mobile-idr.png) — 375px fixed header + Rupiah Demo (IDR) compact formatting (`Rp1,13jt`, `Rp1,5jt`, `Rp113rb/d`)
