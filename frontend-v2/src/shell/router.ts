// URL-backed view state. No router library: three views and a handful of query parameters.
//   ?view=console (default) · ?view=research&s=<section> · ?view=home (Phase 4 placeholder)
// `source` and `run` are carried across views so the selected run follows the user.

import { useEffect, useState } from "react";

export type View = "console" | "research" | "home";
export const VIEWS: ReadonlyArray<{ id: View; label: string }> = [
  { id: "console", label: "Console" },
  { id: "research", label: "Research" },
];

export function currentView(search = window.location.search): View {
  const v = new URLSearchParams(search).get("view");
  return v === "research" || v === "home" ? v : "console";
}

/** Query parameters that describe context rather than one view's local state. */
const SHARED = ["source", "run"] as const;

/** Build a URL for `view`, keeping the shared context and adding `extra`. */
export function hrefFor(view: View, extra: Record<string, string | number | undefined> = {}, search = window.location.search): string {
  const from = new URLSearchParams(search);
  const to = new URLSearchParams();
  if (view !== "console") to.set("view", view);
  for (const k of SHARED) { const v = from.get(k); if (v) to.set(k, v); }
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== "") to.set(k, String(v));
  const qs = to.toString();
  return `${window.location.pathname}${qs ? `?${qs}` : ""}`;
}

const listeners = new Set<() => void>();
window.addEventListener("popstate", () => listeners.forEach((l) => l()));

/** Push (or replace) a URL and tell subscribers. */
export function navigate(href: string, replace = false) {
  if (replace) window.history.replaceState(null, "", href); else window.history.pushState(null, "", href);
  listeners.forEach((l) => l());
}

/** Update query parameters of the current view in place (no new history entry). */
export function setParams(patch: Record<string, string | number | null | undefined>) {
  const q = new URLSearchParams(window.location.search);
  for (const [k, v] of Object.entries(patch)) { if (v === null || v === undefined || v === "") q.delete(k); else q.set(k, String(v)); }
  const qs = q.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
}

/** Re-render on navigation; returns the current search string. */
export function useLocation(): string {
  const [s, set] = useState(window.location.search);
  useEffect(() => {
    const l = () => set(window.location.search);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return s;
}

/** Intercept plain left-clicks on in-app links so navigation is instant and history-correct. */
export function onLinkClick(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(e.currentTarget.getAttribute("href") ?? "/");
}
