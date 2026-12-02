import { useEffect, useRef } from "react";
import { useTheme } from "../theme.jsx";

/*
 * Landing hero, animated (canvas 2D, no libraries). Smriti's idea in one loop:
 *  1. Points of light gather into a soft band: her usual, learned in the first month.
 *  2. A weekly line grows across it. One week jumps out and comes straight back: not flagged.
 *  3. Later the line drifts out and stays out, turns amber, and the second changed week pulses: family told.
 * Pauses when off screen or the tab is hidden. With reduced motion it draws one still frame.
 */

const WEEKS = [0.2, -0.3, 0.1, -0.1, 0.3, -0.2, 2.6, 0.1, -0.3, 0.4, 1.0, 2.3, 2.7, 3.1, 3.4, 3.6];
const BAD = 6;
const FIRST_CHANGED = 11;
const FLAG = 12; // second changed week in a row
const T_FORM = 2.2; // band gathers
const T0 = 2.4; // line starts
const T_WEEK = 0.55; // seconds per week
const T_HOLD = 14; // line starts fading
const T_FADE = 15.4;
const LOOP = 16.5;

export const PHASES = ["Learns her usual", "Ignores one bad week", "Tells the family after 2 weeks"];

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function readColors() {
  const css = getComputedStyle(document.documentElement);
  const c = (n) => css.getPropertyValue(`--${n}`).trim().split(/\s+/).join(",");
  return { accent: c("accent"), warn: c("warn"), ink: c("ink"), ink3: c("ink-3") };
}

export default function HeroField({ onPhase, progressRef = null, paused = false }) {
  const canvasRef = useRef(null);
  const colors = useRef(null);
  const redraw = useRef(null);
  const phaseCb = useRef(onPhase);
  const pausedRef = useRef(paused);
  const resumeRef = useRef(null);
  const { theme } = useTheme();
  phaseCb.current = onPhase;

  // Pause control: stop the loop (one still frame stays on screen), start it again on resume.
  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) resumeRef.current?.();
  }, [paused]);

  // New theme: read the token colours again (a still frame needs a redraw; the loop picks them up itself).
  useEffect(() => {
    colors.current = readColors();
    redraw.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = mulberry32(7);
    let W = 0, H = 0, parts = [], raf = 0, onScreen = true, pausedAt = 0, lastPhase = -1;
    let start = performance.now();
    if (!colors.current) colors.current = readColors();

    function makeParts() {
      const n = Math.round(clamp((W * H) / 190, 500, 1800));
      parts = Array.from({ length: n }, () => {
        const v = (rnd() + rnd() + rnd() - 1.5) / 1.5; // bunched in the middle of the band
        return { u: rnd(), v, ph: rnd() * 6.283, sx: rnd(), sy: rnd(), r: 0.9 + rnd() * 1.7, a: 0.3 + rnd() * 0.7, d: rnd() * 0.55 };
      });
    }

    function layout() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = rect.width;
      H = rect.height;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeParts();
    }

    function label(lines, x, y, align) {
      ctx.textAlign = align;
      lines.forEach(([text, strong], i) => {
        ctx.font = `${strong ? 700 : 500} 13px "Satoshi", system-ui, sans-serif`;
        ctx.fillStyle = `rgb(${strong ? colors.current.ink : colors.current.ink3})`;
        ctx.fillText(text, x, y + i * 16);
      });
    }

    function draw(e) {
      const C = colors.current;
      // time-driven loop, or scrubbed by scroll when a progressRef is given (0..1)
      const scrolled = progressRef != null;
      const t = still ? T_HOLD - 0.01 : scrolled ? clamp(progressRef.current) * (T_HOLD - 0.01) : e % LOOP;
      const form = still ? 1 : scrolled ? clamp(t / T_FORM) : clamp(e / T_FORM);
      const L = W * 0.04, R = W * 0.96, span = R - L, cy = H * 0.6, bh = Math.max(24, H * 0.09);
      const step = span / WEEKS.length;
      const wx = (i) => L + (i + 0.5) * step;
      const wy = (v) => cy - v * bh;
      ctx.clearRect(0, 0, W, H);

      // 1. The band of light: her usual. A soft glow, then the drifting points.
      const glow = ctx.createLinearGradient(0, cy - bh * 1.6, 0, cy + bh * 1.6);
      glow.addColorStop(0, `rgba(${C.accent},0)`);
      glow.addColorStop(0.5, `rgba(${C.accent},${0.13 * form})`);
      glow.addColorStop(1, `rgba(${C.accent},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(L, cy - bh * 1.6, span, bh * 3.2);
      ctx.fillStyle = `rgb(${C.accent})`;
      for (const p of parts) {
        const flow = (p.u + e * 0.011) % 1;
        const bx = L + flow * span;
        const by = cy + p.v * bh + Math.sin(bx * 0.013 + e * 0.7 + p.ph) * bh * 0.16;
        const k = easeOut(clamp(form * 1.55 - p.d));
        const edge = clamp(Math.min(flow, 1 - flow) / 0.07);
        ctx.globalAlpha = p.a * 0.85 * lerp(0.45, edge, k);
        ctx.fillRect(lerp(p.sx * W, bx, k), lerp(p.sy * H, by, k), p.r, p.r);
      }
      ctx.globalAlpha = 1;

      // 2. The weekly line
      const fade = t < T_HOLD ? 1 : 1 - clamp((t - T_HOLD) / (T_FADE - T_HOLD));
      const prog = clamp((t - T0) / T_WEEK, 0, WEEKS.length - 1);
      const phase = t < T0 || prog < BAD ? 0 : prog < FLAG ? 1 : 2;
      if (phase !== lastPhase) {
        lastPhase = phase;
        phaseCb.current?.(phase);
      }
      if (t < T0 || fade <= 0) return;
      ctx.globalAlpha = fade;

      // a four-week window that follows the line: her first month at the start, then it slides right
      // with the newest week (so as you scroll, the lighter block travels with the story)
      const mAlpha = clamp((t - T0) / 0.6);
      const winStart = clamp(prog - 3.5, 0, WEEKS.length - 4);
      const winX = L + winStart * step;
      ctx.fillStyle = `rgba(${C.accent},${0.08 * mAlpha})`;
      ctx.beginPath();
      ctx.roundRect(winX, cy - bh * 1.9, step * 4, bh * 3.8, 8);
      ctx.fill();
      ctx.globalAlpha = fade * mAlpha;
      label([[winStart < 0.5 ? "Her first month" : "The last four weeks", false]], winX + 8, cy - bh * 1.9 - 8, "left");
      ctx.globalAlpha = fade;

      // line, one segment at a time; changed weeks in amber
      ctx.lineWidth = 2.75;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const last = Math.floor(prog);
      for (let i = 0; i < last + 1 && i < WEEKS.length - 1; i++) {
        const k = i < last ? 1 : prog - last;
        if (k <= 0) break;
        const x0 = wx(i), y0 = wy(WEEKS[i]);
        const x1 = lerp(x0, wx(i + 1), k), y1 = lerp(y0, wy(WEEKS[i + 1]), k);
        const hot = i + 1 >= FIRST_CHANGED;
        ctx.strokeStyle = `rgb(${hot ? C.warn : C.accent})`;
        ctx.shadowColor = `rgba(${hot ? C.warn : C.accent},.55)`;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      // week dots
      for (let i = 0; i <= last; i++) {
        const hot = i >= FIRST_CHANGED;
        ctx.fillStyle = `rgb(${hot ? C.warn : C.accent})`;
        ctx.beginPath();
        ctx.arc(wx(i), wy(WEEKS[i]), hot ? 3.6 : 2.6, 0, 6.283);
        ctx.fill();
      }

      // one bad week: pops out, comes back, no flag
      if (prog >= BAD) {
        const a = clamp((prog - BAD) / 0.6);
        ctx.globalAlpha = fade * a;
        ctx.strokeStyle = `rgb(${C.ink3})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wx(BAD), wy(WEEKS[BAD]), 7, 0, 6.283);
        ctx.stroke();
        label([["One bad week", false], ["not flagged", true]], wx(BAD), wy(WEEKS[BAD]) - 32, "center");
      }

      // two weeks of change: the family is told
      if (prog >= FLAG) {
        const since = (prog - FLAG) * T_WEEK + Math.max(0, t - (T0 + (WEEKS.length - 1) * T_WEEK));
        const fx = wx(FLAG), fy = wy(WEEKS[FLAG]);
        for (const off of [0, 0.8]) {
          const k = ((since + off) % 1.6) / 1.6;
          ctx.globalAlpha = fade * (1 - k) * 0.9;
          ctx.strokeStyle = `rgb(${C.warn})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(fx, fy, 6 + k * 26, 0, 6.283);
          ctx.stroke();
        }
        ctx.globalAlpha = fade * clamp(since / 0.4);
        // under the rising line, where nothing else is drawn
        const roomy = step > 24;
        label(roomy ? [["2 weeks of change", false], ["Family told", true]] : [["Family told", true]], R, fy + 28, "right");
      }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      if (!onScreen || document.hidden || pausedRef.current) {
        raf = 0;
        pausedAt = now;
        return;
      }
      draw((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    }
    function resume() {
      if (still || raf || !onScreen || document.hidden || pausedRef.current) return;
      const now = performance.now();
      if (pausedAt) start += now - pausedAt;
      pausedAt = 0;
      raf = requestAnimationFrame(tick);
    }

    layout();
    redraw.current = () => (still || pausedRef.current) && draw((performance.now() - start) / 1000);
    resumeRef.current = resume;
    if (still) draw(0);
    else raf = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      layout();
      if (still) draw(0);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) resume();
    });
    io.observe(canvas);
    const onVis = () => !document.hidden && resume();
    document.addEventListener("visibilitychange", onVis);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      redraw.current = null;
    };
  }, []);

  return <canvas ref={canvasRef} className="hero-canvas" aria-hidden="true" />;
}
