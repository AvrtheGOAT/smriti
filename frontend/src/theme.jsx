import { createContext, useContext, useEffect, useMemo, useState } from "react";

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

  const value = useMemo(() => ({ theme, toggle: () => setTheme((t) => (t === "dark" ? "light" : "dark")) }), [theme]);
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
