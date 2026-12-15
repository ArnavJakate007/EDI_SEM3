import { useEffect, useRef, useState } from "react";
import { BrutalButton, BrutalPanel, BrutalSelect } from "./brutal";
import { downloadSVG, downloadSVGasPNG } from "../lib/exportChart";
import { MARGIN_METRICS, marginSpan, pooledMargin, type MarginMetric, type MarginRow } from "../lib/margins";

type Props = {
  rows: MarginRow[];
  metric: MarginMetric;
  onMetric: (m: MarginMetric) => void;
  title: string;
  /** What each row is ("event category", "frame"), for labels and the caption. */
  unit: string;
  /** Extra classes for grid placement. */
  className?: string;
  selected: string | null;
  /** Filters the table below by a row. Leave out when there is no table to filter:
      the rows are then not clickable and the caption does not promise one. */
  onSelect?: (label: string | null) => void;
  filename: string;
};

const ROW_H = 34;
const TOP = 30;
const RIGHT = 56;
/** The widest the chart draws; past it the panel just has more room around it. */
const MAX_WIDTH = 680;
/** Below this the bars would be too short to compare; the panel scrolls instead. */
const MIN_WIDTH = 288;
/** Under this width the legend line wraps onto two lines. */
const NARROW = 460;

/**
 * Diverging model-minus-Farneback bars around zero: right of the axis the model
 * wins, left it loses, and the length is by how much. Three similar numbers side
 * by side make that comparison work to read; a margin states it outright.
 *
 * Hand-authored SVG rather than a canvas chart, so "export SVG" is the chart
 * itself rather than a re-render, and every bar stays a real DOM node for
 * clicking and for screen readers. The viewBox follows the width the chart is
 * given, one unit to one pixel, so its 11 to 13px labels stay that size on a
 * phone instead of shrinking with the drawing.
 */
export function MarginChart({ rows, metric, onMetric, title, unit, className, selected, onSelect, filename }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(MAX_WIDTH);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      if (w > 0) setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, w)));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const narrow = width < NARROW;
  const top = narrow ? TOP + 16 : TOP;
  const left = Math.round(Math.min(132, Math.max(76, width * 0.26)));
  const height = top + ROW_H * Math.max(rows.length, 1) + 34;
  const plot = width - left - RIGHT;
  const mid = left + plot / 2;
  const span = marginSpan(rows);
  const pooled = pooledMargin(rows);
  const pooledText = pooled !== null ? `pooled ${pooled >= 0 ? "+" : ""}${pooled.toFixed(2)}` : null;

  return (
    <BrutalPanel
      as="figure"
      className={`chart-panel ${className ?? ""}`}
      title={title}
      actions={
        <div className="pill-group">
          <BrutalSelect
            value={metric}
            aria-label="Margin metric"
            onChange={(e) => onMetric(e.target.value as MarginMetric)}
          >
            {MARGIN_METRICS.map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
          </BrutalSelect>
          <BrutalButton size="sm" onClick={() => svgRef.current && downloadSVG(svgRef.current, `${filename}.svg`)}>
            SVG
          </BrutalButton>
          <BrutalButton size="sm" onClick={() => svgRef.current && downloadSVGasPNG(svgRef.current, `${filename}.png`)}>
            PNG
          </BrutalButton>
        </div>
      }
    >
      <div ref={boxRef} className="margin-chart__box">
        {rows.length === 0 ? (
          <p className="muted">No scored {unit}s yet.</p>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            className="margin-chart"
            role="img"
            aria-label={
              `Model minus Farneback ${metric.toUpperCase()} by ${unit}. ` +
              rows.map((r) => `${r.label}: ${r.margin >= 0 ? "+" : ""}${r.margin.toFixed(2)}`).join("; ")
            }
          >
            <text x="0" y="14" fontSize="12" fill="currentColor" opacity="0.7">
              right of the line = the model wins; {metric.toUpperCase()}
              {pooledText && !narrow && `, ${pooledText}`}
            </text>
            {pooledText && narrow && (
              <text x="0" y="30" fontSize="12" fill="currentColor" opacity="0.7">{pooledText}</text>
            )}
            <line x1={mid} y1={top - 6} x2={mid} y2={top + ROW_H * rows.length + 4}
              stroke="currentColor" strokeWidth="2" />
            {rows.map((r, i) => {
              const y = top + i * ROW_H;
              const w = (Math.abs(r.margin) / span) * (plot / 2);
              const x = r.margin >= 0 ? mid : mid - w;
              const win = r.margin >= 0;
              const isSelected = selected === r.label;
              return (
                <g
                  key={r.label}
                  className={onSelect ? "margin-chart__row" : undefined}
                  onClick={onSelect ? () => onSelect(isSelected ? null : r.label) : undefined}
                >
                  <rect x="0" y={y} width={width} height={ROW_H} fill="transparent" />
                  <text x="0" y={y + ROW_H / 2 + 4} fontSize="13" fontWeight={isSelected ? 700 : 500} fill="currentColor">
                    {r.label}
                    <tspan opacity="0.6" fontSize="11"> {r.n > 1 ? `n=${r.n}` : ""}</tspan>
                  </text>
                  <rect
                    x={x} y={y + 7} width={Math.max(w, 2)} height={ROW_H - 14} rx="3"
                    fill={`var(${win ? "--c-model-advantage" : "--c-baseline-advantage"})`}
                    stroke="currentColor" strokeWidth={isSelected ? 3 : 1.5}
                  />
                  <text
                    x={win ? mid + w + 7 : mid - w - 7} y={y + ROW_H / 2 + 4}
                    textAnchor={win ? "start" : "end"} fontSize="12" fontWeight="700" fill="currentColor"
                  >
                    {r.margin >= 0 ? "+" : ""}{r.margin.toFixed(2)}
                  </text>
                </g>
              );
            })}
            <text x={mid} y={height - 10} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.7">
              0 = parity with Farnebäck
            </text>
          </svg>
        )}
      </div>
      {onSelect && rows.length > 0 && (
        <figcaption className="muted small">
          Click a {unit} to filter the table below. {selected && <strong>Filtered: {selected}.</strong>}
        </figcaption>
      )}
    </BrutalPanel>
  );
}
