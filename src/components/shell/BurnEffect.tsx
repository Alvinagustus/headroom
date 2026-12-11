"use client";

import React, { useEffect, useRef, useState } from "react";

type BurnPhase = "idle" | "ignite" | "settle" | "extinguish";

interface FlameParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  radius: number;
  kind: "flame" | "spark" | "smoke";
}

// Deterministic multi-octave 1D noise for organic torn/charred paper edge
function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i) * (1 - u) + hash1(i + 1) * u;
}

function fbm(x: number): number {
  return (
    valueNoise(x * 0.04) * 0.52 +
    valueNoise(x * 0.11 + 17.3) * 0.28 +
    valueNoise(x * 0.27 + 43.1) * 0.14 +
    valueNoise(x * 0.65 + 91.7) * 0.06
  );
}

/**
 * Native HTML5 Canvas organic fire + charred-paper BurnEffect driven ONLY by
 * engine status === "OVER_LIMIT". Zero video, zero external animation libraries.
 * - Ignite (~1.2s): intense fire flare + rising sparks eating the bottom margin.
 * - Settle: realistic low smoldering flames + glowing ember frontier on jagged char.
 * - Extinguish (~650ms): flames die out naturally into curling smoke wisps.
 * - prefers-reduced-motion: renders static jagged charred edge + ember rim once.
 */
export function BurnEffect({ active }: { active: boolean }) {
  const [phase, setPhase] = useState<BurnPhase>(() => (active ? "ignite" : "idle"));
  const phaseRef = useRef<BurnPhase>(phase);
  const prevActive = useRef<boolean>(active);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Initial mount ignite -> settle timer (runs once if mounted already OVER_LIMIT)
  useEffect(() => {
    if (active) {
      timerRef.current = setTimeout(() => setPhase("settle"), 1200);
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subsequent active transitions only (never canceled by phase state changes)
  useEffect(() => {
    const wasActive = prevActive.current;
    prevActive.current = active;
    if (active === wasActive) return;

    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (active && !wasActive) {
      setPhase("ignite");
      timerRef.current = setTimeout(() => setPhase("settle"), 1200);
    } else if (!active && wasActive) {
      setPhase("extinguish");
      timerRef.current = setTimeout(() => setPhase("idle"), 700);
    }
  }, [active]);

  const isIdle = phase === "idle";

  useEffect(() => {
    if (isIdle) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 84;
    let charProfile: Float32Array = new Float32Array(0);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(200, Math.floor(rect.width));
      height = Math.max(72, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      charProfile = new Float32Array(width + 1);
      for (let x = 0; x <= width; x++) {
        // Organic charred edge depth: 7px..21px from bottom
        charProfile[x] = 7 + fbm(x) * 14;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawCharEdge = (alpha: number, emberIntensity: number) => {
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      // 1. Warm toasted paper scorch stain above the char frontier
      const scorchGrad = ctx.createLinearGradient(0, height - 38, 0, height - 6);
      scorchGrad.addColorStop(0, "rgba(180, 83, 9, 0)");
      scorchGrad.addColorStop(0.65, "rgba(124, 45, 18, 0.16)");
      scorchGrad.addColorStop(1, "rgba(67, 20, 7, 0.42)");
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 2) {
        ctx.lineTo(x, height - charProfile[x] - 10);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = scorchGrad;
      ctx.fill();

      // 2. Jagged carbonized black ash body
      const charGrad = ctx.createLinearGradient(0, height - 22, 0, height);
      charGrad.addColorStop(0, "#2A120A");
      charGrad.addColorStop(0.35, "#150D0B");
      charGrad.addColorStop(1, "#090706");
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 2) {
        ctx.lineTo(x, height - charProfile[x]);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = charGrad;
      ctx.fill();

      // 3. Incandescent glowing ember crack along the exact jagged paper edge
      if (emberIntensity > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.beginPath();
        for (let x = 0; x <= width; x += 2) {
          const y = height - charProfile[x];
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(234, 88, 12, ${0.55 * emberIntensity})`;
        ctx.lineWidth = 4.5;
        ctx.stroke();

        ctx.strokeStyle = `rgba(253, 224, 71, ${0.85 * emberIntensity})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    if (reducedMotion) {
      ctx.clearRect(0, 0, width, height);
      drawCharEdge(0.95, 0.65);
      return () => ro.disconnect();
    }

    const particles: FlameParticle[] = [];
    let rafId = 0;
    let lastTime = performance.now();
    let extinguishStart: number | null = null;
    let timeAcc = 0;

    const spawnBatch = (curPhase: BurnPhase) => {
      if (curPhase === "extinguish") {
        // Spawn soft curling smoke wisps only during first 350ms of extinguish
        if (extinguishStart !== null && performance.now() - extinguishStart < 350) {
          const count = Math.max(2, Math.floor(width / 160));
          for (let i = 0; i < count; i++) {
            const x = Math.random() * width;
            const y = height - (charProfile[Math.floor(x)] ?? 10) - 2;
            particles.push({
              x,
              y,
              vx: (Math.random() - 0.5) * 14,
              vy: -(18 + Math.random() * 24),
              life: 0,
              maxLife: 0.45 + Math.random() * 0.35,
              radius: 8 + Math.random() * 10,
              kind: "smoke",
            });
          }
        }
        return;
      }

      const isIgnite = curPhase === "ignite";
      const flameCount = Math.max(
        isIgnite ? 10 : 6,
        Math.floor(width / (isIgnite ? 32 : 58))
      );

      for (let i = 0; i < flameCount; i++) {
        const x = Math.random() * width;
        const edgeY = height - (charProfile[Math.floor(x)] ?? 10);
        particles.push({
          x,
          y: edgeY + 2,
          vx: (Math.random() - 0.5) * 16,
          vy: -(isIgnite ? 38 + Math.random() * 48 : 22 + Math.random() * 28),
          life: 0,
          maxLife: isIgnite ? 0.34 + Math.random() * 0.28 : 0.28 + Math.random() * 0.24,
          radius: isIgnite ? 7 + Math.random() * 11 : 5 + Math.random() * 7,
          kind: "flame",
        });
      }

      // Sparks
      if (Math.random() < (isIgnite ? 0.85 : 0.32)) {
        const x = Math.random() * width;
        const edgeY = height - (charProfile[Math.floor(x)] ?? 10);
        particles.push({
          x,
          y: edgeY,
          vx: (Math.random() - 0.5) * 34,
          vy: -(48 + Math.random() * 58),
          life: 0,
          maxLife: 0.55 + Math.random() * 0.5,
          radius: 1.2 + Math.random() * 1.4,
          kind: "spark",
        });
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      timeAcc += dt;

      const curPhase = phaseRef.current;
      if (curPhase === "extinguish" && extinguishStart === null) {
        extinguishStart = now;
      }

      spawnBatch(curPhase);

      ctx.clearRect(0, 0, width, height);

      // Fade char edge smoothly during extinguish
      let charAlpha = 0.96;
      let emberPower = curPhase === "ignite" ? 1.0 : 0.72 + Math.sin(timeAcc * 6) * 0.12;
      if (curPhase === "extinguish" && extinguishStart !== null) {
        const p = Math.min(1, (now - extinguishStart) / 650);
        charAlpha = Math.max(0, 0.96 * (1 - p));
        emberPower = Math.max(0, 0.6 * (1 - p * 2.2));
      }

      // Draw warm firelight glow behind flames
      if (emberPower > 0.05) {
        const firelight = ctx.createLinearGradient(0, height - 56, 0, height);
        firelight.addColorStop(0, "rgba(234, 88, 12, 0)");
        firelight.addColorStop(0.6, `rgba(249, 115, 22, ${0.14 * emberPower})`);
        firelight.addColorStop(1, `rgba(220, 38, 38, ${0.26 * emberPower})`);
        ctx.fillStyle = firelight;
        ctx.fillRect(0, height - 56, width, 56);
      }

      // Update & render particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const t = pt.life / pt.maxLife; // 0 -> 1

        // Organic turbulent curl
        const sway = Math.sin(pt.y * 0.08 + timeAcc * 8 + pt.x * 0.03) * 18;
        pt.x += (pt.vx + sway * 0.35) * dt;
        pt.y += pt.vy * dt;

        if (pt.kind === "flame") {
          const r = pt.radius * (1 - t * 0.65);
          if (r <= 0.5) continue;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r * 1.45);
          if (t < 0.25) {
            // Hot white-yellow core
            g.addColorStop(0, `rgba(255, 251, 235, ${(1 - t) * 0.85})`);
            g.addColorStop(0.45, `rgba(253, 224, 71, ${(1 - t) * 0.72})`);
            g.addColorStop(0.8, `rgba(249, 115, 22, ${(1 - t) * 0.35})`);
            g.addColorStop(1, "rgba(220, 38, 38, 0)");
          } else if (t < 0.65) {
            // Vivid fire orange body
            g.addColorStop(0, `rgba(251, 146, 60, ${(1 - t) * 0.78})`);
            g.addColorStop(0.55, `rgba(234, 88, 12, ${(1 - t) * 0.52})`);
            g.addColorStop(1, "rgba(185, 28, 28, 0)");
          } else {
            // Crimson fading tip
            g.addColorStop(0, `rgba(220, 38, 38, ${(1 - t) * 0.55})`);
            g.addColorStop(1, "rgba(127, 29, 29, 0)");
          }
          ctx.fillStyle = g;
          ctx.beginPath();
          // Vertically stretched flame wisp
          ctx.ellipse(pt.x, pt.y, r * 0.85, r * 1.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (pt.kind === "spark") {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = `rgba(254, 240, 138, ${1 - t})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.radius * (1 - t * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Soft curling gray smoke
          const r = pt.radius * (0.7 + t * 1.1);
          const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
          g.addColorStop(0, `rgba(41, 37, 36, ${(1 - t) * 0.24})`);
          g.addColorStop(1, "rgba(41, 37, 36, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw jagged charred paper edge on top of flame base so flames lick OUT from behind the burnt rim
      drawCharEdge(charAlpha, emberPower);

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isIdle]);

  if (phase === "idle") return null;

  return (
    <div
      aria-hidden="true"
      data-burn-phase={phase}
      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 overflow-hidden rounded-b-xl"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
