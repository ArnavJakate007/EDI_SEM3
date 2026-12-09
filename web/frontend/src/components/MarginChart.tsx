import { useRef } from "react";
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
  onSelect: (label: string | null) => void;
  filename: string;
};

const ROW_H = 34;
const TOP = 30;
const LEFT = 132;
const RIGHT = 56;
const WIDTH = 680;

/**
 * Diverging model-minus-Farneback bars around zero: right of the axis the model
 * wins, left it loses, and the length is by how much. Three similar numbers side
 * by side make that comparison work to read; a margin states it outright.
 *
 * Hand-authored SVG rather than a canvas chart, so "export SVG" is the chart
 * itself rather than a re-render, and every bar stays a real DOM node for
 * clicking and for screen readers.
 */
export function MarginChart({ rows, metric, onMetric, title, unit, className, selected, onSelect, filename }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const height = TOP + ROW_H * Math.max(rows.length, 1) + 34;
  const plot = WIDTH - LEFT - RIGHT;
  const mid = LEFT + plot / 2;
  const span = marginSpan(rows);
  const pooled = pooledMargin(rows);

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
      {rows.length === 0 ? (
        <p className="muted">No scored {unit}s yet.</p>
      ) : (
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${height}`}
          className="margin-chart"
          role="img"
          aria-label={
            `Model minus Farneback ${metric.toUpperCase()} by ${unit}. ` +
            rows.map((r) => `${r.label}: ${r.margin >= 0 ? "+" : ""}${r.margin.toFixed(2)}`).join("; ")
          }
        >
          <text x="0" y="14" fontSize="12" fill="currentColor" opacity="0.7">
            right of the line = the model wins · {metric.toUpperCase()}
            {pooled !== null && ` · pooled ${pooled >= 0 ? "+" : ""}${pooled.toFixed(2)}`}
          </text>
          <line x1={mid} y1={TOP - 6} x2={mid} y2={TOP + ROW_H * rows.length + 4}
            stroke="currentColor" strokeWidth="2" />
          {rows.map((r, i) => {
            const y = TOP + i * ROW_H;
            const w = (Math.abs(r.margin) / span) * (plot / 2);
            const x = r.margin >= 0 ? mid : mid - w;
            const win = r.margin >= 0;
            const isSelected = selected === r.label;
            return (
              <g key={r.label} className="margin-chart__row" onClick={() => onSelect(isSelected ? null : r.label)}>
                <rect x="0" y={y} width={WIDTH} height={ROW_H} fill="transparent" />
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
      <figcaption className="muted small">
        Click a {unit} to filter the table below. {selected && <strong>Filtered: {selected}.</strong>}
      </figcaption>
    </BrutalPanel>
  );
}
