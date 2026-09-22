import { useEffect, useRef } from "react";
import {
  BarController, BarElement, CategoryScale, Chart, Legend, LinearScale, LogarithmicScale, Tooltip,
  type ChartConfiguration,
} from "chart.js";
import { BrutalPanel } from "./brutal";
import type { ReportSummary } from "../lib/api";

Chart.register(BarController, BarElement, CategoryScale, LinearScale, LogarithmicScale, Tooltip, Legend);

// Ported from the previous dashboard unchanged in content: same metrics, same
// order, same log-scale overall chart, same PSNR-by-category chart, same table.
// Phase 3 upgrades the interaction; Phase 1 only re-skins.
const METRIC_ORDER = ["psnr", "ssim", "fsim", "rmse", "displacement_error", "csi"];
const HIGHER_IS_BETTER = new Set(["psnr", "ssim", "fsim", "csi", "pod"]);

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function methodColour(method: string): string {
  if (method === "model") return token("--model");
  if (method === "farneback") return token("--baseline");
  return token("--text-muted");      // linear and any other reference
}

function baseOptions(): ChartConfiguration<"bar">["options"] {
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
      legend: { labels: { color: text, font, boxWidth: 14, boxHeight: 14 } },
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
    },
    scales: {
      x: { ticks: { color: text, font }, grid: { color: border, lineWidth: 0 }, border: { color: border, width: 3 } },
      y: { ticks: { color: text, font }, grid: { color: token("--text-muted"), lineWidth: 0.5 }, border: { color: border, width: 3 } },
    },
  };
}

function useBarChart(build: () => ChartConfiguration<"bar"> | null, deps: unknown[]) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const config = build();
    if (!config) return;
    const chart = new Chart(canvas.current, config);
    return () => chart.destroy();
  }, deps);
  return canvas;
}

type Props = { summary: ReportSummary | null; theme: "light" | "dark" };

export function MetricsTab({ summary, theme }: Props) {
  const overall = summary?.overall ?? {};
  const methods = Object.keys(overall);
  const byCategory = summary?.by_category ?? {};
  const categories = Object.keys(byCategory);

  const overallCanvas = useBarChart(() => {
    if (!methods.length) return null;
    const labels = METRIC_ORDER.filter((m) => m in (overall[methods[0]] ?? {}));
    const options = baseOptions()!;
    (options.scales!.y as Record<string, unknown>).type = "logarithmic";
    return {
      type: "bar",
      data: {
        labels,
        datasets: methods.map((method) => ({
          label: method,
          backgroundColor: methodColour(method),
          data: labels.map((metric) => overall[method][metric] ?? null),
        })),
      },
      options,
    };
  }, [summary, theme]);

  const categoryCanvas = useBarChart(() => {
    if (!categories.length) return null;
    const catMethods = summary?.methods ?? [];
    const options = baseOptions()!;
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

  if (!methods.length) {
    return (
      <BrutalPanel title="Metrics">
        <p id="metrics-table">No report generated for this run yet. Run <code>sattsr evaluate</code>.</p>
      </BrutalPanel>
    );
  }

  const metrics = METRIC_ORDER.filter((m) => m in overall[methods[0]]);

  return (
    <div className="metrics-grid">
      <BrutalPanel as="figure" title="Model vs baselines · overall" className="chart-panel">
        <div className="chart-box"><canvas id="chart-overall" ref={overallCanvas} /></div>
        <figcaption className="muted small">Log scale: the metrics span four orders of magnitude.</figcaption>
      </BrutalPanel>

      <BrutalPanel as="figure" title="PSNR by event category" className="chart-panel">
        <div className="chart-box">
          {categories.length ? (
            <canvas id="chart-category" ref={categoryCanvas} />
          ) : (
            <p className="muted">No per-category breakdown in this report.</p>
          )}
        </div>
      </BrutalPanel>

      <BrutalPanel title="Comparison against ground truth" className="metrics-table-panel">
        <div className="table-scroll">
          <table id="metrics-table" className="brutal-table">
            <thead>
              <tr>
                <th scope="col">Metric</th>
                {methods.map((m) => <th key={m} scope="col">{m}</th>)}
              </tr>
            </thead>
            <tbody>
              {metrics.map((metric) => {
                const values = methods.map((m) => overall[m][metric]);
                const finite = values.filter((v): v is number => typeof v === "number");
                const best = finite.length
                  ? (HIGHER_IS_BETTER.has(metric) ? Math.max(...finite) : Math.min(...finite))
                  : null;
                return (
                  <tr key={metric}>
                    <th scope="row">{metric}</th>
                    {values.map((v, i) => (
                      <td key={methods[i]} className={v === best ? "win" : undefined}>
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
    </div>
  );
}
