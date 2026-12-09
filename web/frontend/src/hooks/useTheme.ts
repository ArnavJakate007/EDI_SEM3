import { useCallback, useEffect, useState } from "react";

export type ThemeChoice = "system" | "light" | "dark";
const KEY = "sattsr.theme";
const ORDER: ThemeChoice[] = ["system", "light", "dark"];

/**
 * Midnight Atmosphere is dark-first: a visitor with no saved preference gets dark.
 * "system" is a real, saved choice (not the absence of one), so a visitor who picked
 * it keeps following their OS, and one who picked light keeps light.
 */
export const DEFAULT_THEME: ThemeChoice = "dark";

function readStored(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Stamp data-theme before first paint (called from main.tsx) so there is no flash. */
export function applyInitialTheme(): void {
  const choice = readStored();
  if (choice === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
}

function systemDark(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
}

/**
 * Three-state theme, dark by default. "system" stamps nothing on <html>, so the CSS
 * media query decides; an explicit choice stamps data-theme, which the token file honours in
 * both directions. `resolved` is what is actually showing, for canvas/Chart.js
 * code that cannot read a media query.
 */
export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(readStored);
  const [osDark, setOsDark] = useState(systemDark);

  useEffect(() => {
    const root = document.documentElement;
    if (choice === "system") delete root.dataset.theme;
    else root.dataset.theme = choice;
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      /* storage unavailable: the choice still applies for this visit */
    }
  }, [choice]);

  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setOsDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const cycle = useCallback(() => {
    setChoice((c) => ORDER[(ORDER.indexOf(c) + 1) % ORDER.length]);
  }, []);

  const resolved: "light" | "dark" = choice === "system" ? (osDark ? "dark" : "light") : choice;
  return { choice, resolved, cycle };
}
