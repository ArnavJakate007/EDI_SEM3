import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, LogarithmicScale, Tooltip,
  type ChartConfiguration,
} from "chart.js";
import zoomPlugin from "chartjs-plugin-zoom";
import { BrutalBadge, BrutalButton, BrutalPanel } from "./brutal";
import { MarginChart } from "./MarginChart";
import { ReliabilityDiagram } from "./ReliabilityDiagram";
import type { ReportSummary, Validation } from "../lib/api";
import { downloadCanvasPNG } from "../lib/exportChart";
import { applyLegendClick } from "../lib/legend";
import { categoryMargins, frameMargins, type MarginMetric } from "../lib/margins";

Chart.register(
  BarController, BarElement, CategoryScale, LinearScale, LogarithmicScale, Tooltip, Legend, zoomPlugin,
);

// Metric order and the "which way is better" rule are the report's, so the table
// marks the same winner the written report does.
const METRIC_ORDER = ["psnr", "ssim", "fsim", "rmse", "displacement_error", "csi"];
const HIGHER_IS_BETTER = new Set(["psnr", "ssim", "fsim", "csi", "pod"]);

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function methodColour(method: string): string {
  if (method === "model") return token("--c-model-advantage");
  if (method === "farneback") return token("--c-baseline-advantage");
  return token("--text-muted");      // linear and any other reference
}

function baseOptions(): NonNullable<ChartConfiguration<"bar">["options"]> {
  const text = token("--text");
  const border = token("--border");
  const surface = token("--surface");
  const font = { family: token("--font-body").split(",")[0].replace(/"/g, ""), weight: 600 as const };
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    datasets: { bar: { borderColor: border, borderWidth: 2 } },
    plugins: {
      legend: {
        labels: { color: text, font, boxWidth: 14, boxHeight: 14 },
        // Click toggles one series; shift-click isolates it. See lib/legend.
        onClick: (event, item, legend) => {
          const chart = legend.chart;
          applyLegendClick(
            {
              count: chart.data.datasets.length,
              isVisible: (i) => chart.isDatasetVisible(i),
              setVisible: (i, visible) => chart.setDatasetVisibility(i, visible),
            },
            item.datasetIndex ?? 0,
            Boolean((event.native as MouseEvent | undefined)?.shiftKey),
          );
          chart.update();
        },
      },
      tooltip: {
        backgroundColor: surface,
        borderColor: border,
        borderWidth: 3,
        titleColor: text,
        bodyColor: text,
        cornerRadius: 8,
        displayColors: true,
        titleFont: font,
        bodyFont: { ...font, family: "IBM Plex Mono" },
      },
      zoom: {
        zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: "y" },
        pan: { enabled: true, mode: "y" },
        limits: { y: { min: "original", max: "original" } },
      },
    },
    scales: {
      x: { ticks: { color: text, font }, grid: { color: border, lineWidth: 0 }, border: { color: border, width: 3 } },
      y: {
        ticks: { color: text, font },
        grid: { color: token("--text-muted"), lineWidth: 0.5 },
        border: { color: border, width: 3 },
      },
    },
  };
}

function useBarChart(build: () => ChartConfiguration<"bar"> | null, deps: unknown[]) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chart = useRef<Chart<"bar"> | null>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const config = build();
    if (!config) return;
    chart.current = new Chart(canvas.current, config);
    return () => {
      chart.current?.destroy();
      chart.current = null;
    };
  }, deps);
  return { canvas, chart };
}

/**
 * A canvas chart is invisible to a screen reader, so every one carries the same
 * numbers as a visually-hidden table.
 */
function ChartData({ caption, columns, rows }: {
  caption: string;
  columns: string[];
  rows: Array<[string, Array<number | null | undefined>]>;
}) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr><th scope="col">Series</th>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map(([label, values]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            {values.map((v, i) => <td key={columns[i]}>{v == null ? "no data" : v.toFixed(4)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Props = {
  summary: ReportSummary | null;
  validation: Validation | null;
  runId: string;
  theme: "light" | "dark";
};

export function MetricsTab({ summary, validation, runId, theme }: Props) {
  const [metric, setMetric] = useState<MarginMetric>("psnr");
  const [selected, setSelected] = useState<string | null>(null);

  const overall = summary?.overall ?? {};
  const methods = Object.keys(overall);
  const byCategory = summary?.by_category ?? {};
  const categories = Object.keys(byCategory);

  // Categories when the run has an evaluation report; otherwise per-frame margins
  // from the holdout validation, which needs no report at all.
  const fromReport = categories.length > 0;
  const marginRows = useMemo(
    () => (fromReport ? categoryMargins(summary, metric) : frameMargins(validation?.frames ?? [], metric)),
    [fromReport, summary, validation, metric],
  );

  const overallChart = useBarChart(() => {
    if (!methods.length) return null;
    const labels = METRIC_ORDER.filter((m) => m in (overall[methods[0]] ?? {}));
    const options = baseOptions();
    (options.scales!.y as Record<string, unknown>).type = "logarithmic";
    return {
      type: "bar",
      data: {
        labels,
        datasets: methods.map((method) => ({
          label: method,
          backgroundColor: methodColour(method),
          data: labels.map((m) => overall[method][m] ?? null),
        })),
      },
      options,
    };
  }, [summary, theme]);

  const categoryChart = useBarChart(() => {
    if (!categories.length) return null;
    const catMethods = summary?.methods ?? [];
    const options = baseOptions();
    (options.scales!.y as Record<string, unknown>).title = {
      display: true, text: "PSNR (dB)", color: token("--text"),
    };
    return {
      type: "bar",
      data: {
        labels: categories,
        datasets: catMethods.map((method) => ({
          label: method,
          backgroundColor: methodColour(method),
          data: categories.map((c) => byCategory[c]?.[method]?.psnr ?? null),
        })),
      },
      options,
    };
  }, [summary, theme]);

  const hasAnything = methods.length > 0 || (validation?.frames.length ?? 0) > 0;
  if (!hasAnything) {
    return (
      <BrutalPanel title="Metrics">
        <p id="metrics-table">
          No report and no holdout validation for this run. Run <code>sattsr evaluate</code>, or
          re-run inference with <code>--holdout</code>.
        </p>
      </BrutalPanel>
    );
  }

  // The table shows the whole run, or one category once a margin bar is clicked.
  const tableSource = selected && byCategory[selected] ? byCategory[selected] : overall;
  const tableMethods = Object.keys(tableSource);
  const metrics = tableMethods.length
    ? METRIC_ORDER.filter((m) => m in (tableSource[tableMethods[0]] ?? {}))
    : [];

  return (
    <div className="metrics-grid">
      <MarginChart
        rows={marginRows}
        metric={metric}
        onMetric={setMetric}
        title={fromReport ? "Model vs Farnebäck by event type" : "Model vs Farnebäck by frame"}
        unit={fromReport ? "category" : "frame"}
        className="chart-panel--wide"
        selected={selected}
        onSelect={fromReport ? setSelected : () => undefined}
        filename={`${runId}-margin-${metric}`}
      />

      <ReliabilityDiagram bins={null} />

      {methods.length > 0 && (
        <>
          <BrutalPanel
            as="figure"
            title="Model vs baselines · overall"
            className="chart-panel"
            actions={
              <BrutalButton size="sm"
                onClick={() => overallChart.canvas.current &&
                  downloadCanvasPNG(overallChart.canvas.current, `${runId}-overall.png`)}>
                PNG
              </BrutalButton>
            }
          >
            <div className="chart-box"><canvas id="chart-overall" ref={overallChart.canvas} aria-hidden="true" /></div>
            <ChartData
              caption="Model versus baselines, overall"
              columns={METRIC_ORDER.filter((m) => m in (overall[methods[0]] ?? {}))}
              rows={methods.map((method) => [
                method,
                METRIC_ORDER.filter((m) => m in (overall[methods[0]] ?? {}))
                  .map((m) => overall[method][m]),
              ])}
            />
            <figcaption className="muted small">
              Log scale: the metrics span four orders of magnitude. Click a legend entry to hide a
              series, shift-click to isolate it, scroll to zoom the axis.
            </figcaption>
          </BrutalPanel>

          <BrutalPanel
            as="figure"
            title="PSNR by event category"
            className="chart-panel"
            actions={
              <BrutalButton size="sm"
                onClick={() => categoryChart.canvas.current &&
                  downloadCanvasPNG(categoryChart.canvas.current, `${runId}-category.png`)}>
                PNG
              </BrutalButton>
            }
          >
            <div className="chart-box">
              {categories.length ? (
                <canvas id="chart-category" ref={categoryChart.canvas} aria-hidden="true" />
              ) : (
                <p className="muted">No per-category breakdown in this report.</p>
              )}
            </div>
            {categories.length > 0 && (
              <ChartData
                caption="PSNR by event category, in decibels"
                columns={categories}
                rows={(summary?.methods ?? []).map((method) => [
                  method, categories.map((c) => byCategory[c]?.[method]?.psnr),
                ])}
              />
            )}
          </BrutalPanel>
        </>
      )}

      {metrics.length > 0 && (
        <BrutalPanel
          title="Comparison against ground truth"
          className="metrics-table-panel"
          actions={
            selected ? (
              <div className="pill-group">
                <BrutalBadge tone="header">{selected} only</BrutalBadge>
                <BrutalButton size="sm" onClick={() => setSelected(null)}>Clear filter</BrutalButton>
              </div>
            ) : undefined
          }
        >
          <div className="table-scroll">
            <table id="metrics-table" className="brutal-table">
              <thead>
                <tr>
                  <th scope="col">Metric</th>
                  {tableMethods.map((m) => <th key={m} scope="col">{m}</th>)}
                </tr>
              </thead>
              <tbody>
                {metrics.map((m) => {
                  const values = tableMethods.map((k) => tableSource[k][m]);
                  const finite = values.filter((v): v is number => typeof v === "number");
                  const best = finite.length
                    ? (HIGHER_IS_BETTER.has(m) ? Math.max(...finite) : Math.min(...finite))
                    : null;
                  return (
                    <tr key={m}>
                      <th scope="row">{m}</th>
                      {values.map((v, i) => (
                        <td key={tableMethods[i]} className={v === best ? "win" : undefined}>
                          {typeof v === "number" ? v.toFixed(4) : "—"}
                          {v === best && <span className="sr-only"> (best)</span>}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </BrutalPanel>
      )}
    </div>
  );
}
