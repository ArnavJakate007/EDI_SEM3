// Chart primitives for the Research view. Plain SVG: thin marks, solid hairline grids, shape + colour
// identity, direct labels, a hover/keyboard tooltip on every plotted mark, and a table view per figure.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { niceDomain, niceTicks } from "../domain/metrics";
import { utcLabel } from "../domain/time";

export type Role = "model" | "baseline" | "observed" | "truth" | "adv-model" | "adv-base" | "tie" | "neutral";
export const ROLE_COLOR: Record<Role, string> = {
  model: "var(--syn)", baseline: "var(--violet)", observed: "var(--obs)", truth: "var(--truth)",
  "adv-model": "var(--adv-model)", "adv-base": "var(--adv-base)", tie: "var(--tie)", neutral: "var(--mute)",
};

/** Element width, tracked with a ResizeObserver (disconnected on unmount). */
export function useWidth<T extends HTMLElement>(fallback = 640): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el); setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Marker shapes so identity never rests on colour alone: model ◇, baseline □, observed ●, truth ▲. */
export function Marker({ role, x, y, r = 4.5, filled }: { role: Role; x: number; y: number; r?: number; filled?: boolean }) {
  const c = ROLE_COLOR[role];
  const common = { stroke: c, strokeWidth: 1.8, fill: filled ? c : "var(--panel)", paintOrder: "stroke" as const };
  if (role === "model") return <path d={`M${x} ${y - r - 1}L${x + r + 1} ${y}L${x} ${y + r + 1}L${x - r - 1} ${y}Z`} {...common} />;
  if (role === "baseline") return <rect x={x - r + 0.5} y={y - r + 0.5} width={2 * r - 1} height={2 * r - 1} {...common} />;
  if (role === "truth") return <path d={`M${x} ${y - r - 1}L${x + r + 1} ${y + r}L${x - r - 1} ${y + r}Z`} {...common} fill={c} />;
  return <circle cx={x} cy={y} r={r} {...common} fill={c} />;
}

export function Swatch({ role }: { role: Role }) {
  return <svg className="sw" viewBox="0 0 14 14" aria-hidden="true"><Marker role={role} x={7} y={7} r={4} filled={role === "observed" || role === "truth"} /></svg>;
}

/** Names every series above its plot, so identity does not depend on end labels or colour. */
export function SeriesLegend({ items }: { items: Array<{ role: Role; label: string }> }) {
  return <div className="legend-row">{items.map((i) => <span key={i.label}><Swatch role={i.role} />{i.label}</span>)}</div>;
}

/** Floating tooltip inside a positioned wrapper. Clamped so it never leaves the figure. */
export function Tip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(200);
  useLayoutEffect(() => { if (ref.current) setW(ref.current.offsetWidth); });
  const left = Math.min(Math.max(8, x + 14), Math.max(8, width - w - 8));
  const flip = x + 14 + w > width - 8 && x - w - 14 > 8;
  return <div ref={ref} className="tip" role="status" style={{ left: flip ? x - w - 14 : left, top: Math.max(4, y - 12) }}>{children}</div>;
}

export function TipRow({ role, label, value, strong }: { role?: Role; label: ReactNode; value: ReactNode; strong?: boolean }) {
  return <div className={`tip-row${strong ? " strong" : ""}`}>{role ? <Swatch role={role} /> : <i />}<span>{label}</span><b>{value}</b></div>;
}

type M = { l: number; r: number; t: number; b: number };

function YAxis({ ticks, y, m, w, fmt, title }: { ticks: number[]; y: (v: number) => number; m: M; w: number; fmt: (v: number) => string; title: string }) {
  return (
    <g className="ax">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? "zero" : "grid"} />
          <text x={m.l - 8} y={y(t)} dy="0.32em" textAnchor="end">{fmt(t)}</text>
        </g>
      ))}
      <text className="ax-title" x={m.l} y={m.t - 8}>{title}</text>
    </g>
  );
}

export type Pt = { key: number; x: number; y: number | null };
export type Series = { id: string; label: string; role: Role; points: Pt[] };

/**
 * Values over time for one or two series (model, baseline). Hover or arrow keys move a crosshair;
 * click or Enter selects that frame. Flagged frames get a ring.
 */
export function TimeChart(p: {
  series: Series[]; height?: number; yTitle: string; fmtY: (v: number) => string; zero?: boolean;
  selected?: number | null; onSelect?: (key: number) => void; flags?: ReadonlySet<number>;
  tip: (key: number) => ReactNode; label: string;
}) {
  const [wrap, w] = useWidth<HTMLDivElement>();
  const h = p.height ?? 280;
  const narrow = w < 520;
  const m: M = { l: 52, r: narrow ? 16 : 132, t: 30, b: 34 };
  const keys = useMemo(() => [...new Set(p.series.flatMap((s) => s.points.map((q) => q.key)))], [p.series]);
  const xs = p.series.flatMap((s) => s.points.map((q) => q.x));
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const ys = p.series.flatMap((s) => s.points.map((q) => q.y)).filter((v): v is number => v !== null && Number.isFinite(v));
  const [lo, hi] = niceDomain(ys, p.zero);
  const X = (v: number) => m.l + (x1 > x0 ? ((v - x0) / (x1 - x0)) * (w - m.l - m.r) : (w - m.l - m.r) / 2);
  const Y = (v: number) => m.t + (1 - (v - lo) / (hi - lo || 1)) * (h - m.t - m.b);
  const yt = niceTicks(lo, hi, narrow ? 3 : 4);
  const xTickEvery = Math.max(1, Math.ceil(keys.length / Math.max(2, Math.floor((w - m.l - m.r) / 74))));
  const byKey = new Map(p.series[0]?.points.map((q) => [q.key, q.x]));
  const [hover, setHover] = useState<number | null>(null);
  const active = hover ?? null;

  const nearest = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect(), px = clientX - r.left;
    let best = keys[0], bd = Infinity;
    for (const k of keys) { const d = Math.abs(X(byKey.get(k) ?? 0) - px); if (d < bd) { bd = d; best = k; } }
    return best;
  };
  const path = (pts: Pt[]) => {
    let d = "", pen = false;
    for (const q of pts) { if (q.y === null || !Number.isFinite(q.y)) { pen = false; continue; } d += `${pen ? "L" : "M"}${X(q.x).toFixed(1)} ${Y(q.y).toFixed(1)}`; pen = true; }
    return d;
  };
  const ax = active !== null ? byKey.get(active) : undefined;

  return (
    <div className="chart" ref={wrap}>
      <svg width={w} height={h} role="img" aria-label={p.label} tabIndex={0}
        onPointerMove={(e) => setHover(nearest(e.clientX, e.currentTarget))} onPointerLeave={() => setHover(null)}
        onClick={(e) => p.onSelect?.(nearest(e.clientX, e.currentTarget))}
        onBlur={() => setHover(null)}
        onKeyDown={(e) => {
          const i = keys.indexOf(active ?? p.selected ?? keys[0]);
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setHover(keys[Math.min(keys.length - 1, Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1)))]); }
          if ((e.key === "Enter" || e.key === " ") && active !== null) { e.preventDefault(); p.onSelect?.(active); }
        }}>
        <YAxis ticks={yt} y={Y} m={m} w={w} fmt={p.fmtY} title={p.yTitle} />
        <g className="ax">
          {keys.filter((_, i) => i % xTickEvery === 0).map((k) => <text key={k} x={X(byKey.get(k) ?? 0)} y={h - m.b + 20} textAnchor="middle">{utcLabel(byKey.get(k) ?? 0)}</text>)}
          <line x1={m.l} x2={w - m.r} y1={h - m.b} y2={h - m.b} className="base" />
        </g>
        {p.selected !== null && p.selected !== undefined && byKey.has(p.selected) && (
          <line className="sel-line" x1={X(byKey.get(p.selected)!)} x2={X(byKey.get(p.selected)!)} y1={m.t} y2={h - m.b} />
        )}
        {ax !== undefined && <line className="cross" x1={X(ax)} x2={X(ax)} y1={m.t} y2={h - m.b} />}
        {p.series.map((s) => (
          <g key={`${s.id}/${p.yTitle}`}>
            <path className="line draw" pathLength={1} d={path(s.points)} stroke={ROLE_COLOR[s.role]} />
            {s.points.map((q) => q.y !== null && Number.isFinite(q.y) && (
              <g key={q.key} className="pt">
                {p.flags?.has(q.key) && s === p.series[0] && <circle cx={X(q.x)} cy={Y(q.y)} r={10} className="flag" />}
                <Marker role={s.role} x={X(q.x)} y={Y(q.y)} r={q.key === active || q.key === p.selected ? 5.5 : 4} filled={q.key === p.selected} />
              </g>
            ))}
            {!narrow && (() => {
              const last = [...s.points].reverse().find((q) => q.y !== null && Number.isFinite(q.y));
              const short = s.label.replace(/\s*\(.*\)$/, "");
              return last ? <text className="end-label" x={w - m.r + 12} y={Y(last.y!)} dy="0.32em">{short.length > 20 ? `${short.slice(0, 19)}…` : short}</text> : null;
            })()}
          </g>
        ))}
      </svg>
      {active !== null && ax !== undefined && <Tip x={X(ax)} y={m.t + 8} width={w}>{p.tip(active)}</Tip>}
    </div>
  );
}

/** Per-frame signed advantage as diverging bars around zero. Positive = model better (green, up). */
export function MarginChart(p: {
  rows: Array<{ key: number; x: number; margin: number | null; outcome: "model" | "baseline" | "tie" | "missing" }>;
  height?: number; yTitle: string; fmtY: (v: number) => string; modelName: string; baseName: string;
  selected?: number | null; onSelect?: (key: number) => void; tip: (key: number) => ReactNode; label: string;
}) {
  const [wrap, w] = useWidth<HTMLDivElement>();
  const h = p.height ?? 256;
  const m: M = { l: 52, r: 16, t: 30, b: 50 };
  const vals = p.rows.map((r) => r.margin).filter((v): v is number => v !== null);
  const ext = Math.max(...vals.map(Math.abs), 1e-9);
  const lo = -ext, hi = ext;
  const yt = niceTicks(lo, hi, 4).filter((t) => Math.abs(t) <= ext * 1.0001);
  const Y = (v: number) => m.t + (1 - (v - lo) / (hi - lo)) * (h - m.t - m.b);
  const n = p.rows.length, band = (w - m.l - m.r) / Math.max(1, n);
  const bw = Math.max(2, Math.min(26, band - 3));
  const X = (i: number) => m.l + band * (i + 0.5);
  const [hover, setHover] = useState<number | null>(null);
  const idxAt = (clientX: number, el: SVGSVGElement) => Math.min(n - 1, Math.max(0, Math.floor((clientX - el.getBoundingClientRect().left - m.l) / band)));
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((w - m.l - m.r) / 74))));
  const role = (o: string): Role => (o === "model" ? "adv-model" : o === "baseline" ? "adv-base" : "tie");

  return (
    <div className="chart" ref={wrap}>
      <svg width={w} height={h} role="img" aria-label={p.label} tabIndex={0}
        onPointerMove={(e) => setHover(idxAt(e.clientX, e.currentTarget))} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onClick={(e) => p.onSelect?.(p.rows[idxAt(e.clientX, e.currentTarget)].key)}
        onKeyDown={(e) => {
          const i = hover ?? Math.max(0, p.rows.findIndex((r) => r.key === p.selected));
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setHover(Math.min(n - 1, Math.max(0, i + (e.key === "ArrowRight" ? 1 : -1)))); }
          if ((e.key === "Enter" || e.key === " ") && hover !== null) { e.preventDefault(); p.onSelect?.(p.rows[hover].key); }
        }}>
        <YAxis ticks={yt} y={Y} m={m} w={w} fmt={p.fmtY} title={p.yTitle} />
        <text className="dir-label up" x={w - m.r} y={m.t - 8} textAnchor="end">▲ {p.modelName} better</text>
        <text className="dir-label down" x={w - m.r} y={h - 4} textAnchor="end">▼ {p.baseName} better</text>
        {hover !== null && <rect className="hover-band" x={m.l + band * hover} y={m.t} width={band} height={h - m.t - m.b} />}
        {p.rows.map((r, i) => {
          if (r.margin === null) return <text key={r.key} x={X(i)} y={Y(0) - 4} className="missing" textAnchor="middle">–</text>;
          const y0 = Y(0), y1 = Y(r.margin), top = Math.min(y0, y1), hh = Math.max(1, Math.abs(y1 - y0));
          const up = r.margin >= 0;
          return (
            <g key={r.key} className="bar-g" style={{ transformOrigin: `0 ${y0}px`, animationDelay: `${Math.min(i * 14, 400)}ms` }}>
              <rect x={X(i) - bw / 2} y={top} width={bw} height={hh} rx={Math.min(3, bw / 2)} fill={ROLE_COLOR[role(r.outcome)]} className={r.key === p.selected ? "bar sel" : "bar"} />
              {r.outcome === "tie" && <line x1={X(i) - bw / 2} x2={X(i) + bw / 2} y1={y0} y2={y0} stroke="var(--tie)" strokeWidth={2} />}
              <title>{up ? "model better" : "baseline better"}</title>
            </g>
          );
        })}
        <g className="ax">
          {p.rows.map((r, i) => i % every === 0 && <text key={r.key} x={X(i)} y={h - m.b + 20} textAnchor="middle">{utcLabel(r.x)}</text>)}
        </g>
      </svg>
      {hover !== null && <Tip x={X(hover)} y={m.t + 8} width={w}>{p.tip(p.rows[hover].key)}</Tip>}
    </div>
  );
}

/** Two overlaid distributions as step lines over shared bins (share of finite pixels, %). */
export function DistChart(p: {
  edges: number[]; series: Array<{ id: string; label: string; role: Role; counts: number[]; total: number }>;
  height?: number; xTitle: string; label: string; fmtX: (v: number) => string;
  /** Cumulative share (≤ x) instead of per-bin share: readable when one bin holds most pixels. */
  cumulative?: boolean;
  /** What is being counted ("pixels", "tracked tiles"). */
  of?: string;
}) {
  const [wrap, w] = useWidth<HTMLDivElement>();
  const h = p.height ?? 220;
  const m: M = { l: 48, r: 16, t: 30, b: 44 };
  const perBin = p.series.map((s) => s.counts.map((c) => (s.total ? (100 * c) / s.total : 0)));
  const shares = p.cumulative ? perBin.map((b) => { let acc = 0; return b.map((v) => (acc += v)); }) : perBin;
  const hi = p.cumulative ? 100 : niceDomain(shares.flat(), true)[1];
  const lo0 = p.edges[0], hi0 = p.edges[p.edges.length - 1];
  const X = (v: number) => m.l + ((v - lo0) / (hi0 - lo0)) * (w - m.l - m.r);
  const Y = (v: number) => m.t + (1 - v / (hi || 1)) * (h - m.t - m.b);
  const [hover, setHover] = useState<number | null>(null);
  const nb = p.edges.length - 1;
  const binAt = (clientX: number, el: SVGSVGElement) => Math.min(nb - 1, Math.max(0, Math.floor(((clientX - el.getBoundingClientRect().left - m.l) / (w - m.l - m.r)) * nb)));
  const step = (vals: number[]) => p.cumulative
    ? `M${X(p.edges[0]).toFixed(1)} ${Y(0).toFixed(1)}` + vals.map((v, i) => `L${X(p.edges[i + 1]).toFixed(1)} ${Y(v).toFixed(1)}`).join("")
    : vals.map((v, i) => `${i ? "L" : "M"}${X(p.edges[i]).toFixed(1)} ${Y(v).toFixed(1)}H${X(p.edges[i + 1]).toFixed(1)}`).join("");
  return (
    <div className="chart" ref={wrap}>
      <svg width={w} height={h} role="img" aria-label={p.label} tabIndex={0}
        onPointerMove={(e) => setHover(binAt(e.clientX, e.currentTarget))} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setHover((v) => Math.min(nb - 1, Math.max(0, (v ?? 0) + (e.key === "ArrowRight" ? 1 : -1)))); } }}>
        <YAxis ticks={p.cumulative ? [0, 25, 50, 75, 100] : niceTicks(0, hi, 3)} y={Y} m={m} w={w} fmt={(v) => `${v}%`} title={p.cumulative ? `Share of ${p.of ?? "pixels"} at or below x` : `Share of ${p.of ?? "pixels"}`} />
        <g className="ax">
          {niceTicks(lo0, hi0, w < 480 ? 4 : 6).map((t) => <text key={t} x={X(t)} y={h - m.b + 18} textAnchor="middle">{p.fmtX(t)}</text>)}
          <text className="ax-title" x={w - m.r} y={h - 6} textAnchor="end">{p.xTitle}</text>
          <line x1={m.l} x2={w - m.r} y1={h - m.b} y2={h - m.b} className="base" />
        </g>
        {hover !== null && <rect className="hover-band" x={X(p.edges[hover])} y={m.t} width={X(p.edges[hover + 1]) - X(p.edges[hover])} height={h - m.t - m.b} />}
        {p.series.map((s, k) => (
          <g key={s.id}>
            {!p.cumulative && <path d={`${step(shares[k])}V${Y(0)}H${X(p.edges[0])}Z`} fill={ROLE_COLOR[s.role]} opacity={0.08} />}
            <path className="line draw" pathLength={1} d={step(shares[k])} stroke={ROLE_COLOR[s.role]} />
          </g>
        ))}
      </svg>
      {hover !== null && (
        <Tip x={X(p.edges[hover + 1])} y={m.t + 8} width={w}>
          <div className="tip-h">{p.cumulative ? `≤ ${p.fmtX(p.edges[hover + 1])}` : `${p.fmtX(p.edges[hover])} – ${p.fmtX(p.edges[hover + 1])}`}</div>
          {p.series.map((s, k) => <TipRow key={s.id} role={s.role} label={s.label} value={`${shares[k][hover].toFixed(1)}%`} />)}
        </Tip>
      )}
    </div>
  );
}

/**
 * Predicted σ against observed RMS error, same scale on both axes, diagonal = calibrated.
 * Below the plot, the pixel count of each bin (how much each point is worth).
 */
export function ReliabilityChart(p: {
  points: Array<{ x: number; y: number; n: number; key?: number }>; role: Role; height?: number;
  xTitle: string; yTitle: string; label: string; connect?: boolean; showCounts?: boolean; zones?: boolean;
  tip: (i: number) => ReactNode; onSelect?: (i: number) => void;
}) {
  const [wrap, w] = useWidth<HTMLDivElement>();
  const counts = p.showCounts ?? true;
  const plot = Math.min(w - 64, (p.height ?? 340) - (counts ? 70 : 40));
  const m: M = { l: 52, r: 12, t: 28, b: 40 };
  const hiV = niceDomain([...p.points.map((q) => q.x), ...p.points.map((q) => q.y)], true)[1];
  const X = (v: number) => m.l + (v / hiV) * plot;
  const Y = (v: number) => m.t + (1 - v / hiV) * plot;
  const ticks = niceTicks(0, hiV, 4);
  const maxN = Math.max(...p.points.map((q) => q.n), 1);
  const [hover, setHover] = useState<number | null>(null);
  const totalH = m.t + plot + m.b + (counts ? 62 : 0);
  const sorted = [...p.points].map((q, i) => ({ ...q, i })).sort((a, b) => a.x - b.x);
  return (
    <div className="chart" ref={wrap}>
      <svg width={w} height={totalH} role="img" aria-label={p.label} tabIndex={0}
        onKeyDown={(e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setHover((v) => Math.min(p.points.length - 1, Math.max(0, (v ?? -1) + (e.key === "ArrowRight" ? 1 : -1)))); } if (e.key === "Enter" && hover !== null) p.onSelect?.(hover); }}
        onBlur={() => setHover(null)}>
        <g className="ax">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={m.l + plot} y1={Y(t)} y2={Y(t)} className="grid" />
              <line x1={X(t)} x2={X(t)} y1={m.t} y2={m.t + plot} className="grid" />
              <text x={m.l - 8} y={Y(t)} dy="0.32em" textAnchor="end">{t}</text>
              <text x={X(t)} y={m.t + plot + 18} textAnchor="middle">{t}</text>
            </g>
          ))}
          <text className="ax-title" x={m.l} y={m.t - 10}>{p.yTitle}</text>
          <text className="ax-title" x={m.l + plot} y={m.t + plot + 34} textAnchor="end">{p.xTitle}</text>
        </g>
        <line className="diag" x1={X(0)} y1={Y(0)} x2={X(hiV)} y2={Y(hiV)} />
        <text className="diag-label" x={X(hiV * 0.62)} y={Y(hiV * 0.62)} dx={-6} dy={-8} textAnchor="end" transform={`rotate(-45 ${X(hiV * 0.62)} ${Y(hiV * 0.62)})`}>calibrated: error = σ</text>
        {p.zones !== false && <text className="zone" x={m.l + 10} y={m.t + 16}>errors larger than claimed</text>}
        {p.zones !== false && <text className="zone" x={m.l + plot - 10} y={m.t + plot - 10} textAnchor="end">errors smaller than claimed</text>}
        {p.connect !== false && <path className="line draw" pathLength={1} stroke={ROLE_COLOR[p.role]} d={sorted.map((q, k) => `${k ? "L" : "M"}${X(q.x)} ${Y(q.y)}`).join("")} />}
        {p.points.map((q, i) => (
          <g key={i} className="pt" onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onClick={() => p.onSelect?.(i)} style={{ cursor: p.onSelect ? "pointer" : undefined }}>
            <circle cx={X(q.x)} cy={Y(q.y)} r={13} fill="transparent" />
            <Marker role={p.role === "model" ? "model" : p.role} x={X(q.x)} y={Y(q.y)} r={hover === i ? 6 : 4.5} filled={hover === i} />
          </g>
        ))}
        {counts && (
          <g>
            <text className="ax-title" x={m.l} y={m.t + plot + 58}>Pixels per bin</text>
            <line x1={m.l} x2={m.l + plot} y1={m.t + plot + 96} y2={m.t + plot + 96} className="grid" />
            {p.points.map((q, i) => {
              const bh = Math.max(2, (q.n / maxN) * 24);
              return <rect key={i} x={X(q.x) - 3} y={m.t + plot + 96 - bh} width={6} height={bh} rx={2} fill="var(--mute)" opacity={hover === i ? 0.9 : 0.45} />;
            })}
          </g>
        )}
      </svg>
      {hover !== null && p.points[hover] && <Tip x={X(p.points[hover].x)} y={Y(p.points[hover].y)} width={w}>{p.tip(hover)}</Tip>}
    </div>
  );
}

/** Frame composition along true time: observed ●, synthetic ◇, held-out truth ▲ beneath. */
export function FrameStrip(p: {
  frames: Array<{ index: number; ms: number; synthetic: boolean; truth: boolean }>;
  selected?: number | null; onSelect?: (i: number) => void; label: string;
}) {
  const [wrap, w] = useWidth<HTMLDivElement>();
  const h = 84, m = { l: 10, r: 10 };
  const t0 = p.frames[0]?.ms ?? 0, t1 = p.frames[p.frames.length - 1]?.ms ?? 1;
  const X = (ms: number) => m.l + ((ms - t0) / (t1 - t0 || 1)) * (w - m.l - m.r);
  const [hover, setHover] = useState<number | null>(null);
  const every = Math.max(1, Math.ceil(p.frames.length / Math.max(2, Math.floor(w / 64))));
  const gap = (w - m.l - m.r) / Math.max(1, p.frames.length - 1);
  const mr = gap < 10 ? 2.4 : 3.6; // smaller marks when frames are densely packed (phones, long runs)
  const near = (clientX: number, el: SVGSVGElement) => {
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0, bd = Infinity;
    p.frames.forEach((f, i) => { const d = Math.abs(X(f.ms) - px); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  return (
    <div className="chart" ref={wrap}>
      <svg width={w} height={h} role="img" aria-label={p.label} tabIndex={0}
        onPointerMove={(e) => setHover(near(e.clientX, e.currentTarget))} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
        onClick={(e) => p.onSelect?.(p.frames[near(e.clientX, e.currentTarget)].index)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); setHover((v) => Math.min(p.frames.length - 1, Math.max(0, (v ?? -1) + (e.key === "ArrowRight" ? 1 : -1)))); }
          if (e.key === "Enter" && hover !== null) p.onSelect?.(p.frames[hover].index);
        }}>
        <line x1={m.l} x2={w - m.r} y1={30} y2={30} className="strip-axis" />
        {p.frames.map((f, i) => (
          <g key={f.index}>
            {f.synthetic
              ? <><line x1={X(f.ms)} x2={X(f.ms)} y1={22} y2={38} stroke="var(--syn)" strokeDasharray="2 2" opacity={0.6} /><Marker role="model" x={X(f.ms)} y={30} r={mr} filled={f.index === p.selected} /></>
              : <><line x1={X(f.ms)} x2={X(f.ms)} y1={16} y2={44} stroke="var(--obs)" opacity={0.55} strokeWidth={1.5} /><Marker role="observed" x={X(f.ms)} y={30} r={mr} filled /></>}
            {f.truth && <Marker role="truth" x={X(f.ms)} y={50} r={mr * 0.85} filled />}
            {i % every === 0 && <text className="strip-lab" x={X(f.ms)} y={74} textAnchor="middle">{utcLabel(f.ms).slice(0, 5)}</text>}
          </g>
        ))}
        {hover !== null && <line className="cross" x1={X(p.frames[hover].ms)} x2={X(p.frames[hover].ms)} y1={8} y2={58} />}
      </svg>
      {hover !== null && (
        <Tip x={X(p.frames[hover].ms)} y={6} width={w}>
          <div className="tip-h">{utcLabel(p.frames[hover].ms, true)} · frame {p.frames[hover].index}</div>
          <TipRow role={p.frames[hover].synthetic ? "model" : "observed"} label={p.frames[hover].synthetic ? "Synthetic (model output)" : "Observed"} value="" />
          {p.frames[hover].truth && <TipRow role="truth" label="Held-out truth available" value="" />}
          {p.onSelect && <div className="tip-foot">Click to open in the Console</div>}
        </Tip>
      )}
    </div>
  );
}

/** Polar histogram of the bearing motion goes towards (16 sectors), one ring per set. */
export function Rose({ sets, size = 220 }: { sets: Array<{ role: Role; label: string; counts: number[] }>; size?: number }) {
  const c = size / 2, R = c - 26;
  const max = Math.max(1, ...sets.flatMap((s) => s.counts));
  const n = sets[0]?.counts.length ?? 16;
  const wedge = (k: number, r: number) => {
    const a0 = ((k - 0.42) / n) * 2 * Math.PI, a1 = ((k + 0.42) / n) * 2 * Math.PI;
    const p = (a: number, rr: number) => `${(c + rr * Math.sin(a)).toFixed(1)} ${(c - rr * Math.cos(a)).toFixed(1)}`;
    return `M${c} ${c}L${p(a0, r)}A${r} ${r} 0 0 1 ${p(a1, r)}Z`;
  };
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Direction of motion: ${sets.map((s) => s.label).join(", ")}`} className="rose">
      {[0.33, 0.66, 1].map((f) => <circle key={f} cx={c} cy={c} r={R * f} className="grid" fill="none" />)}
      <line x1={c} x2={c} y1={c - R} y2={c + R} className="grid" /><line x1={c - R} x2={c + R} y1={c} y2={c} className="grid" />
      {["N", "E", "S", "W"].map((d, i) => <text key={d} className="rose-lab" x={c + (R + 14) * Math.sin((i * Math.PI) / 2)} y={c - (R + 14) * Math.cos((i * Math.PI) / 2)} dy="0.32em" textAnchor="middle">{d}</text>)}
      {sets.map((s) => (
        <g key={s.label} className="draw-fade">
          {s.counts.map((v, k) => v > 0 && <path key={k} d={wedge(k, R * Math.sqrt(v / max))} fill={ROLE_COLOR[s.role]} fillOpacity={sets.length > 1 ? 0.28 : 0.5} stroke={ROLE_COLOR[s.role]} strokeWidth={1.2} />)}
        </g>
      ))}
    </svg>
  );
}

/** A number that eases to its new value (skipped under reduced motion). */
export function useTween(value: number | null, ms = 520): number | null {
  const [v, setV] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (value === null || !Number.isFinite(value)) { setV(value); from.current = value; return; }
    const start = from.current;
    if (start === null || !Number.isFinite(start) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(value); from.current = value; return; }
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      const cur = start + (value - start) * e;
      setV(cur); from.current = cur;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return v;
}

export function Num({ value, digits = 2 }: { value: number | null; digits?: number }) {
  const v = useTween(value);
  return <>{v === null || !Number.isFinite(v) ? "—" : v.toFixed(digits)}</>;
}
