/*
 * Hand-made Lottie animations for Smriti (played with the LottieFiles dotLottie player).
 * Kept small and written here so no third-party animation files are needed.
 * Per the motion rules: transform and opacity only, never scale from 0, under 500 ms for UI feedback.
 */

const rgb = (r, g, b) => [r / 255, g / 255, b / 255, 1];
const ACCENT = rgb(58, 91, 176); // periwinkle blue, the one accent
const WHITE = rgb(255, 255, 255);

const still = (k) => ({ a: 0, k });
const keys = (frames) => ({
  a: 1,
  k: frames.map(([t, s], i) => (i < frames.length - 1
    ? { t, s, o: { x: [0.2], y: [0] }, i: { x: [0], y: [1] } }
    : { t, s })),
});
const transform = (extra = {}) => ({
  o: still(100), r: still(0), p: still([32, 32, 0]), a: still([0, 0, 0]), s: still([100, 100, 100]), ...extra,
});
const groupTransform = { ty: "tr", p: still([0, 0]), a: still([0, 0]), s: still([100, 100]), r: still(0), o: still(100) };

function layer(ind, nm, shapes, ks, op) {
  return { ddd: 0, ind, ty: 4, nm, sr: 1, ks, ao: 0, shapes, ip: 0, op, st: 0, bm: 0 };
}

/** Check mark drawing itself inside an accent disc. 30 frames at 60 fps (500 ms). */
export const CHECK = (() => {
  const op = 30;
  const disc = layer(2, "disc", [{
    ty: "gr", nm: "g", it: [
      { ty: "el", nm: "e", p: still([0, 0]), s: still([56, 56]) },
      { ty: "fl", nm: "f", c: still(ACCENT), o: still(100), r: 1 },
      groupTransform,
    ],
  }], transform({ o: keys([[0, [0]], [10, [100]]]), s: keys([[0, [90, 90, 100]], [14, [100, 100, 100]]]) }), op);
  const tick = layer(1, "tick", [{
    ty: "gr", nm: "g", it: [
      { ty: "sh", nm: "p", ks: still({ c: false, v: [[-12, 1], [-4, 9], [13, -9]], i: [[0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0]] }) },
      { ty: "st", nm: "s", c: still(WHITE), o: still(100), w: still(6), lc: 2, lj: 2 },
      { ty: "tm", nm: "t", s: still(0), e: keys([[8, [0]], [26, [100]]]), o: still(0), m: 1 },
      groupTransform,
    ],
  }], transform(), op);
  return { v: "5.7.4", fr: 60, ip: 0, op, w: 64, h: 64, nm: "smriti-check", ddd: 0, assets: [], layers: [tick, disc] };
})();
