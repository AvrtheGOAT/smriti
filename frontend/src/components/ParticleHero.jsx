import { useEffect, useRef } from "react";

/*
 * The landing hero: points of light that flow from the Smriti band, into a brain (her memory),
 * into the line of her weeks (her usual, one bad week, then the lasting change that tells the family).
 * Ported from the earlier prototype's band -> heart -> heartbeat (C:\SAGE\frontend\js\orb.js),
 * with Smriti's own story. Three.js, loaded only on the landing page.
 *
 * Colours come from the page tokens: the accent for the points, amber (--warn) for the changed weeks.
 * Glowing (additive) on dark, solid on light. It turns slowly on its own and does not react to the cursor. Pauses with the page's pause control, off screen and in
 * hidden tabs. Reduced motion: one still brain. No WebGL: onFail().
 */

export const SHAPES = ["The band", "Her memory", "Her weeks, in one line"];

const rnd = (a, b) => a + Math.random() * (b - a);

// move a shape so the middle of its bounding box sits at the origin (the tilt and the graph's layout
// otherwise leave the band and the line off-centre behind the name)
function centre(p) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[i + k]); hi[k] = Math.max(hi[k], p[i + k]); }
  }
  const mid = lo.map((v, k) => (v + hi[k]) / 2);
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) p[i + k] -= mid[k];
  return p;
}

function band(N) {
  const p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    let x, y, z;
    if (i < N * 0.12) {
      // the band's face: a rounded slab on the front of the ring
      x = rnd(-0.55, 0.55); y = rnd(-0.42, 0.42); z = 1.62 + rnd(0, 0.16);
    } else {
      const a = Math.random() * Math.PI * 2, w = rnd(-0.38, 0.38), r = 1.55 + rnd(-0.05, 0.05);
      x = w; y = Math.sin(a) * r; z = Math.cos(a) * r;
    }
    // tilt the ring so it reads as a band on a wrist
    const tx = 0.5, ty = -0.6;
    const y1 = y * Math.cos(tx) - z * Math.sin(tx), z1 = y * Math.sin(tx) + z * Math.cos(tx);
    const x2 = x * Math.cos(ty) + z1 * Math.sin(ty), z2 = -x * Math.sin(ty) + z1 * Math.cos(ty);
    p.set([x2, y1, z2], i * 3);
  }
  return p;
}

// sample N points evenly along a set of polylines (by length), drawn as a soft line of light
function alongLines(N, lines, thickness = 0.035) {
  const segs = [];
  let total = 0;
  for (const line of lines) {
    for (let k = 1; k < line.length; k++) {
      const [x0, y0] = line[k - 1], [x1, y1] = line[k];
      const len = Math.hypot(x1 - x0, y1 - y0);
      segs.push([x0, y0, x1, y1, total, len]);
      total += len;
    }
  }
  const p = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const L = Math.random() * total;
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (segs[mid][4] + segs[mid][5] < L) lo = mid + 1; else hi = mid; }
    const [x0, y0, x1, y1, start, len] = segs[lo];
    const f = len ? (L - start) / len : 0;
    const r = Math.pow(Math.random(), 2) * thickness, a = Math.random() * Math.PI * 2;
    p.set([x0 + (x1 - x0) * f + Math.cos(a) * r, y0 + (y1 - y0) * f + Math.sin(a) * r, rnd(-0.06, 0.06)], i * 3);
  }
  return p;
}

// Her memory: a brain seen from above, two hemispheres with a gap between them, outline plus curling folds
// (line-art style, drawn here from scratch)
function brain(N) {
  const lines = [];
  const GAP = 0.09, W = 1.05, H = 1.32;
  for (const side of [1, -1]) {
    // outline: a "D" per hemisphere, the curved side bumpy with gyri, the inner edge straight
    const outline = [];
    for (let k = 0; k <= 140; k++) {
      const t = -Math.PI / 2 + (Math.PI * k) / 140;
      const bump = 1 + 0.045 * Math.sin(t * 11) + 0.025 * Math.sin(t * 23 + 1);
      outline.push([side * (GAP + W * Math.cos(t) * bump), H * Math.sin(t) * (0.98 + 0.02 * bump)]);
    }
    outline.push([side * GAP, H * 0.95], [side * GAP, -H * 0.95]);
    lines.push(outline);
    // folds: wavy lines across the hemisphere that end in a small curl
    const folds = [
      [0.88, 0.18, 0.62, 1], [0.48, 0.12, 0.78, -1], [0.05, 0.2, 0.72, 1],
      [-0.4, 0.1, 0.8, -1], [-0.82, 0.16, 0.6, 1],
    ];
    for (const [y0, x0, len, dir] of folds) {
      const fold = [];
      for (let k = 0; k <= 40; k++) {
        const s = k / 40;
        fold.push([side * (GAP + x0 + s * len), y0 + 0.07 * Math.sin(s * Math.PI * 3)]);
      }
      // curl at the end
      const [ex, ey] = fold[fold.length - 1];
      for (let k = 1; k <= 18; k++) {
        const a = (k / 18) * Math.PI * 1.4;
        fold.push([ex + side * 0.1 * Math.sin(a), ey + dir * 0.1 * (1 - Math.cos(a))]);
      }
      lines.push(fold);
    }
  }
  return alongLines(N, lines);
}

// Her weeks: the same story as the chart further down the page
const WEEKS = [0.2, -0.3, 0.1, -0.1, 0.3, -0.2, 2.6, 0.1, -0.3, 0.4, 1.0, 2.3, 2.7, 3.1, 3.4, 3.6];
const FIRST_CHANGED = 11, FLAG = 12;
function graph(N) {
  const p = new Float32Array(N * 3);
  const changed = new Uint8Array(N);
  const X0 = -2.0, X1 = 2.1, Y0 = -0.75, UNIT = 0.36;
  const xs = WEEKS.map((_, k) => X0 + (X1 - X0) * k / (WEEKS.length - 1));
  const ys = WEEKS.map((v) => Y0 + v * UNIT);
  const seg = [0];
  for (let k = 1; k < WEEKS.length; k++) seg.push(seg[k - 1] + Math.hypot(xs[k] - xs[k - 1], ys[k] - ys[k - 1]));
  const total = seg[seg.length - 1];
  for (let i = 0; i < N; i++) {
    const pick = Math.random();
    let x, y, z;
    if (pick < 0.62) {
      // along the line, evenly by length so the spike gets as many points as the flat parts
      const L = Math.random() * total;
      let k = 1;
      while (seg[k] < L) k++;
      const f = (L - seg[k - 1]) / (seg[k] - seg[k - 1]);
      x = xs[k - 1] + (xs[k] - xs[k - 1]) * f; y = ys[k - 1] + (ys[k] - ys[k - 1]) * f;
      const r = Math.pow(Math.random(), 2) * 0.06, a = Math.random() * Math.PI * 2;
      x += Math.cos(a) * r * 0.5; y += Math.sin(a) * r; z = Math.cos(a) * r * 3 + rnd(-0.08, 0.08);
      if (k > FIRST_CHANGED) changed[i] = 1;
    } else if (pick < 0.94) {
      // her usual: a soft band of points around the baseline
      x = rnd(X0 - 0.1, X1 + 0.1); y = Y0 + (Math.random() + Math.random() - 1) * UNIT * 0.95; z = rnd(-0.25, 0.25);
    } else {
      // the ring around the second changed week: the family is told
      const a = Math.random() * Math.PI * 2, r = 0.2 + rnd(-0.015, 0.015);
      x = xs[FLAG] + Math.cos(a) * r; y = ys[FLAG] + Math.sin(a) * r; z = rnd(-0.03, 0.03);
      changed[i] = 1;
    }
    p.set([x, y, z], i * 3);
  }
  return { p, changed };
}

export default function ParticleHero({ paused = false, onPhase, onFail }) {
  const host = useRef(null);
  const ctl = useRef({ paused });
  const phaseCb = useRef(onPhase);
  phaseCb.current = onPhase;
  ctl.current.paused = paused;
  useEffect(() => { if (!paused) ctl.current.kick?.(); }, [paused]);

  useEffect(() => {
    let disposed = false;
    let teardown = () => {};
    (async () => {
      const THREE = await import("three");
      if (disposed || !host.current) return;
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
      } catch {
        onFail?.();
        return;
      }
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const small = matchMedia("(max-width: 40rem)").matches;
      const N = small ? 4500 : 9500;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      host.current.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
      camera.position.set(0, 0, 7.2);

      const g = graph(N);
      const shapes = [centre(band(N)), centre(brain(N)), centre(g.p)];
      const pos = new Float32Array(shapes[0]);
      const delay = new Float32Array(N).map(() => Math.random());
      const phase = new Float32Array(N).map(() => Math.random() * Math.PI * 2);
      const jitter = new Float32Array(N).map(() => 0.78 + Math.random() * 0.22);

      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const col = new Float32Array(N * 3);
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));

      // round, soft sprite
      const dot = document.createElement("canvas");
      dot.width = dot.height = 64;
      const c = dot.getContext("2d"), grd = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, "rgba(255,255,255,1)"); grd.addColorStop(0.45, "rgba(255,255,255,.85)"); grd.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = grd; c.fillRect(0, 0, 64, 64);
      const sprite = new THREE.CanvasTexture(dot);
      const mat = new THREE.PointsMaterial({ size: small ? 0.055 : 0.045, map: sprite, vertexColors: true, transparent: true, depthWrite: false });
      const points = new THREE.Points(geo, mat);
      const group = new THREE.Group();
      group.add(points);
      scene.add(group);

      // per-shape colours: accent everywhere, amber for the changed weeks in the graph
      const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/).map((v) => +v / 255);
      let base = [0, 0, 0], warn = [0, 0, 0];
      function paint() {
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        base = token("--accent");
        warn = token("--warn");
        mat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
        mat.opacity = dark ? 0.9 : 1;
        // on paper the points need more body than on dark, where they glow
        mat.size = (small ? 0.055 : 0.045) * (dark ? 1 : 1.45);
        mat.needsUpdate = true;
        if (ctl.current.raf === 0) render();
      }
      const mo = new MutationObserver(paint);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

      function layout() {
        const r = host.current?.getBoundingClientRect();
        if (!r || !r.width) return;
        renderer.setSize(r.width, r.height, false);
        camera.aspect = r.width / r.height;
        camera.updateProjectionMatrix();
        // as large as the canvas allows: the shapes are about 4.6 units wide and 3.4 tall
        const visibleH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
        const visibleW = visibleH * camera.aspect;
        group.scale.setScalar(Math.min(2.2, visibleW / 4.9, visibleH / 3.95));
        if (ctl.current.raf === 0) render();
      }

      // morph timing (as in the prototype)
      const HOLD = 3.4, MORPH = 1.8;
      let from = 0, to = 0, morphStart = -1, holdUntil = HOLD, clock = 0, last = performance.now();
      const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const say = (k) => phaseCb.current?.(k);

      function render() { renderer.render(scene, camera); }
      function step(dt) {
        clock += dt;
        if (morphStart < 0 && clock > holdUntil) { from = to; to = (to + 1) % shapes.length; morphStart = clock; say(to); }
        let t = 1;
        if (morphStart >= 0) {
          t = (clock - morphStart) / MORPH;
          if (t >= 1) { t = 1; morphStart = -1; from = to; holdUntil = clock + HOLD; }
        }
        const A = shapes[from], B = shapes[to];
        for (let i = 0; i < N; i++) {
          const k = ease(Math.min(1, Math.max(0, (t - delay[i] * 0.35) / 0.65)));
          const w = Math.sin(clock * 1.3 + phase[i]) * 0.016;
          const o = i * 3;
          pos[o] = A[o] + (B[o] - A[o]) * k + w;
          pos[o + 1] = A[o + 1] + (B[o + 1] - A[o + 1]) * k + w;
          pos[o + 2] = A[o + 2] + (B[o + 2] - A[o + 2]) * k;
          // colour follows the shape: amber only where the graph's changed weeks are
          const ca = from === 2 && g.changed[i] ? warn : base, cb = to === 2 && g.changed[i] ? warn : base;
          const j = jitter[i];
          col[o] = (ca[0] + (cb[0] - ca[0]) * k) * j;
          col[o + 1] = (ca[1] + (cb[1] - ca[1]) * k) * j;
          col[o + 2] = (ca[2] + (cb[2] - ca[2]) * k) * j;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        // a slow, steady turn of its own; it does not follow the cursor
        group.rotation.y = Math.sin(clock * 0.25) * 0.25;
      }

      let visible = true;
      ctl.current.raf = 0;
      const frame = (now) => {
        if (!visible || document.hidden || ctl.current.paused || reduced) { ctl.current.raf = 0; return; }
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        step(dt);
        render();
        ctl.current.raf = requestAnimationFrame(frame);
      };
      ctl.current.kick = () => {
        if (ctl.current.raf || reduced) return;
        last = performance.now();
        ctl.current.raf = requestAnimationFrame(frame);
      };

      paint();
      layout();
      if (reduced) {
        // one still brain: her memory
        from = to = 1;
        say(1);
        step(0);
        render();
      } else {
        say(0);
        step(0);
        render();
        ctl.current.kick();
      }

      const ro = new ResizeObserver(layout);
      ro.observe(host.current);
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) ctl.current.kick(); });
      io.observe(host.current);
      const onVis = () => !document.hidden && ctl.current.kick();
      document.addEventListener("visibilitychange", onVis);

      teardown = () => {
        cancelAnimationFrame(ctl.current.raf);
        ctl.current.raf = 0;
        ctl.current.kick = null;
        ro.disconnect(); io.disconnect(); mo.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        geo.dispose(); mat.dispose(); sprite.dispose(); renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => onFail?.());
    return () => { disposed = true; teardown(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={host} className="hero-band" aria-hidden="true" />;
}
