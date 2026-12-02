import { lazy, Suspense, useMemo, useState } from "react";
import { prefersReducedMotion } from "./motion.jsx";
import Icon from "./Icon.jsx";

// The LottieFiles player (dotLottie, MIT) is loaded only when an animation is first shown.
const Player = lazy(async () => {
  const mod = await import("@lottiefiles/dotlottie-react");
  const wasm = (await import("@lottiefiles/dotlottie-web/dotlottie-player.wasm?url")).default;
  mod.setWasmUrl(wasm); // serve the player from this app, not a CDN
  return { default: mod.DotLottieReact };
});

/**
 * A small Lottie animation that plays once (or on hover). With reduced motion, or before the
 * player loads, a matching Material icon is shown instead, so the meaning never depends on motion.
 */
export default function LottieIcon({ data, size = 24, fallback, fallbackClass = "", replayOnHover = false, label }) {
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const [player, setPlayer] = useState(null);
  const json = useMemo(() => JSON.stringify(data), [data]);
  const still = <Icon name={fallback} className={fallbackClass} label={label} style={{ fontSize: size }} />;
  if (reduced) return still;
  return (
    <span className="lottie" style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label}
      aria-hidden={label ? undefined : "true"}
      onPointerEnter={replayOnHover ? () => player && (player.stop(), player.play()) : undefined}>
      <Suspense fallback={still}>
        <Player data={json} autoplay loop={false} style={{ width: size, height: size }} dotLottieRefCallback={setPlayer} />
      </Suspense>
    </span>
  );
}
