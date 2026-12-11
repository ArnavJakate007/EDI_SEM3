import type { ReactNode } from "react";

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const wrap = (d: ReactNode, vb = "0 0 24 24") => <svg viewBox={vb} aria-hidden="true" focusable="false" {...S}>{d}</svg>;

export const Icon = {
  observe: wrap(<><circle cx="12" cy="12" r="3.2" /><path d="M2.5 12c2.6-4.6 6-7 9.5-7s6.9 2.4 9.5 7c-2.6 4.6-6 7-9.5 7s-6.9-2.4-9.5-7z" /></>),
  compare: wrap(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /><path d="M8.5 10l-2 2 2 2M15.5 10l2 2-2 2" /></>),
  error: wrap(<><path d="M4 18c3-9 5-9 8-3s5 3 8-9" /><path d="M4 20h16" /></>),
  sigma: wrap(<path d="M17 5H7l5.5 7L7 19h10" />),
  winds: wrap(<><path d="M3 9h11a3 3 0 1 0-3-3" /><path d="M3 15h15a3 3 0 1 1-3 3" /><path d="M3 12h7" /></>),
  export: wrap(<><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5" /><path d="M5 19h14" /></>),
  play: <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M8 5.5v13l11-6.5z" /></svg>,
  pause: <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><rect x="7" y="5.5" width="3.8" height="13" rx="1" /><rect x="13.2" y="5.5" width="3.8" height="13" rx="1" /></svg>,
  prev: wrap(<path d="M15 6l-6 6 6 6" />),
  next: wrap(<path d="M9 6l6 6-6 6" />),
  prevObs: wrap(<><path d="M7 5v14" /><path d="M18 6l-7 6 7 6" /></>),
  nextObs: wrap(<><path d="M17 5v14" /><path d="M6 6l7 6-7 6" /></>),
  fit: wrap(<><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>),
  fill: wrap(<><rect x="3" y="3" width="18" height="18" rx="1" /><path d="M8 8h8v8H8z" /></>),
  grid: wrap(<><path d="M4 9h16M4 15h16M9 4v16M15 4v16" /></>),
  plus: wrap(<path d="M12 5v14M5 12h14" />),
  minus: wrap(<path d="M5 12h14" />),
  pan: wrap(<><path d="M12 3v18M3 12h18" /><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></>),
  region: wrap(<rect x="5" y="5" width="14" height="14" rx="1" strokeDasharray="3 3" />),
  details: wrap(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16" /></>),
  swap: wrap(<path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />),
  collapsePanel: wrap(<path d="M7 6l6 6-6 6M17 5v14" />),
  expandPanel: wrap(<path d="M17 6l-6 6 6 6M7 5v14" />),
  close: wrap(<path d="M6 6l12 12M18 6L6 18" />),
};

export type Role = "observed" | "synthetic" | "model" | "truth" | "baseline" | "error" | "sigma";

/** Shape + colour, so provenance never relies on colour alone. */
export function Glyph({ role }: { role: Role }) {
  // The --glyph-* variables are set by the Console; elsewhere the earlier colours apply.
  const c = { observed: "var(--obs)", synthetic: "var(--syn)", model: "var(--syn)", truth: "var(--truth)", baseline: "var(--glyph-baseline, var(--mute))", error: "var(--err)", sigma: "var(--glyph-sigma, var(--err))" }[role];
  if (role === "observed") return <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill={c} /></svg>;
  if (role === "synthetic" || role === "model") return <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1l5 5-5 5-5-5z" fill="none" stroke={c} strokeWidth="1.5" /></svg>;
  if (role === "truth") return <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5l5 9H1z" fill={c} /></svg>;
  if (role === "error") return <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" fill="none" stroke={c} strokeWidth="1.8" /></svg>;
  if (role === "sigma") return <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1v6M3 4h6M3 10.5h6" fill="none" stroke={c} strokeWidth="1.5" /></svg>;
  return <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" fill="none" stroke={c} strokeWidth="1.5" /></svg>;
}
