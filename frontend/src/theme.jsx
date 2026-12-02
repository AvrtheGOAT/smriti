import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";

// preload the ink mask so the first switch never waits for it
if (typeof window !== "undefined") new Image().src = "/ink-mask.svg";

const KEY = "smriti-theme";
const ThemeContext = createContext(null);

function initial() {
  const t = document.documentElement.getAttribute("data-theme");
  return t === "dark" ? "dark" : "light";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(initial);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* storage unavailable: the choice lasts for this tab only */
    }
  }, [theme]);

  // Switch the page's theme attribute before React re-renders, so components that read colours from CSS
  // during render or in their own effects (charts, canvases) get the new theme, not the old one.
  // With a click event, the new theme spreads from the button like an ink blot soaking into paper
  // (View Transitions API, ported from the earlier prototype's motion-kit.js). Reduced motion, or a
  // browser without View Transitions, switches at once.
  const value = useMemo(() => ({
    theme,
    toggle: (event) => {
      const next = theme === "dark" ? "light" : "dark";
      const apply = () => {
        document.documentElement.setAttribute("data-theme", next);
        flushSync(() => setTheme(next));
      };
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const btn = event?.currentTarget;
      if (!btn || reduced || document.hidden || !document.startViewTransition) {
        apply();
        return;
      }
      const r = btn.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const root = document.documentElement;
      root.classList.add("ink-reveal");
      const vt = document.startViewTransition(apply);
      vt.ready.then(() => {
        // the blot covers about 70% of its own box, so the box must reach well past the farthest corner
        const end = radius * 3.2, start = 8;
        root.animate({
          maskSize: [`${start}px ${start}px`, `${end * 0.35}px ${end * 0.35}px`, `${end}px ${end}px`],
          maskPosition: [`${x - start / 2}px ${y - start / 2}px`, `${x - end * 0.175}px ${y - end * 0.175}px`, `${x - end / 2}px ${y - end / 2}px`],
          offset: [0, 0.35, 1],
        }, { duration: 1000, easing: "cubic-bezier(0.45, 0, 0.2, 1)", pseudoElement: "::view-transition-new(root)", fill: "both" });
      }).catch(() => {});
      vt.finished.finally(() => root.classList.remove("ink-reveal"));
    },
  }), [theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

/** Resolved token colours for SVG charts, which can't rely on CSS variables in attributes. */
export function useChartColors() {
  const { theme } = useTheme();
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const rgb = (name, a = 1) => `rgb(${css.getPropertyValue(`--${name}`).trim().replace(/\s+/g, ", ")}, ${a})`;
    return {
      line: rgb("accent"),
      ink3: rgb("ink-3"),
      grid: rgb("line"),
      usual: rgb("ok", 0.12),
      change: rgb("warn"),
      flagged: rgb("warn", 0.1),
      ok: rgb("ok", 0.8),
      info: rgb("info", 0.75),
      warn: rgb("warn", 0.85),
      danger: rgb("danger", 0.85),
      surface: rgb("surface"),
    };
    // theme is the trigger: the CSS variables change with it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}
