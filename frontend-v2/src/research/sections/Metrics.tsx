import { useState } from "react";
import { availableMetrics, betterWord, finite, fmt, METRIC_ORDER, METRICS, outcome, summarise, type MetricKey } from "../../domain/metrics";
import { utcLabel } from "../../domain/time";
import { Num, SeriesLegend, Swatch, TimeChart, TipRow } from "../charts";
import type { ResearchCtx } from "../useResearch";
import { ConsoleLink, Figure, SectionHead, Seg, Skeleton, Unavailable } from "../ui";

export function noValidation(ctx: ResearchCtx, what: string) {
  if (ctx.validation.state === "loading") return <Skeleton h={320} />;
  if (ctx.validation.state === "error") return <Unavailable title="Validation could not be loaded" why={ctx.validation.message} />;
  return (
    <Unavailable id="unavailable-validation" title={`No ${what} for this run`}
      why={ctx.manifest.holdout
        ? "The run withheld observations, but no validation file was written, so nothing can be scored."
        : `${ctx.run.run_id} kept every observation as input. Without a withheld observation at a synthetic time there is no truth to score against, and no metric is computed rather than an invented one.`}
      needs={[<>A <b>holdout run</b>: every other observation withheld and kept as truth (<span className="mono">sattsr infer --holdout</span>).</>, <>The backend then serves <span className="mono">/api/runs/{"{id}"}/validation</span> with per-frame metrics.</>]} />
  );
}

export function Metrics({ ctx }: { ctx: ResearchCtx }) {
  const [key, setKey] = useState<MetricKey>("mae");
  const rows = ctx.rows;
  const have = availableMetrics(rows);
  const def = METRICS[key];
  const sm = summarise(rows.map((r) => r.model[key])), sb = summarise(rows.map((r) => r.base[key]));
  const report = ctx.report.state === "ready" ? ctx.report.value : null;

  const disabled: Partial<Record<MetricKey, string>> = {};
  for (const k of METRIC_ORDER) if (!have.includes(k)) disabled[k] = k === "bias"
    ? "Not in validation.json. Per-frame bias is computed from the fields in Error analysis."
    : `Not reported for this run${ctx.demo && k === "fsim" ? " (the demo does not approximate FSIM)" : ""}.`;

  return (
    <>
      <SectionHead n="02" title="Performance metrics" lede={<>Every metric the validation carries, frame by frame against held-out truth. MAE leads because it reads directly in kelvin. The backend's own head-to-head verdict defaults to <b>PSNR</b>, not MAE; see Head-to-head.</>} />
      {rows.length === 0 ? noValidation(ctx, "performance metrics") : (
        <>
          <div className="toolbar">
            <Seg label="Metric" value={key} onChange={setKey} disabled={disabled}
              options={METRIC_ORDER.map((k) => ({ id: k, label: METRICS[k].label, hint: METRICS[k].name }))} />
            <span className={`dir dir-${def.better}`}>{def.better === "lower" ? "↓" : def.better === "higher" ? "↑" : "→0"} {betterWord(def.better)}</span>
          </div>

          <div className="metric-hero" data-testid="metric-hero">
            <div className="mh-def">
              <h2>{def.name}</h2>
              <p>{def.definition}</p>
              <p className="fine">Run level: mean of {sm.n} per-frame values. Frame level: the chart below.{ctx.demo ? " Demo values, not SatTSR performance." : ""}</p>
            </div>
            {[{ s: sm, role: "model" as const, name: ctx.source.modelName }, { s: sb, role: "baseline" as const, name: ctx.source.baselineName }].map(({ s, role, name }) => (
              <div className="mh-num" key={role} data-role={role}>
                <span className="lbl"><Swatch role={role} />{name}</span>
                <b className="num"><Num value={s.mean} digits={def.digits} />{def.unit && <small>{def.unit}</small>}</b>
                <span className="fine mono">range {fmt(s.min, key, false)}–{fmt(s.max, key, false)}{s.sd !== null ? ` · sd ${s.sd.toFixed(def.digits)}` : ""}</span>
              </div>
            ))}
          </div>

          <Figure id="fig-trend" title={<>{def.label} per held-out frame</>}
            caption={<>Each point is one synthetic frame scored against the observation withheld at that time. {def.better === "lower" ? "Lower" : "Higher"} is better. Click a point to select the frame.</>}
            source={ctx.demo ? "Source: demo validation, computed in the browser from the generated scene." : "Source: /api/runs/{id}/validation."}
            actions={ctx.selected !== null && <ConsoleLink run={ctx.run.run_id} index={ctx.selected} mode="error">Frame {ctx.selected} in Console</ConsoleLink>}
            table={
              <table className="dt"><thead><tr><th>Frame</th><th>Time (UTC)</th><th>{ctx.source.modelName}</th><th>{ctx.source.baselineName}</th></tr></thead>
                <tbody>{rows.map((r) => <tr key={r.index}><td className="mono">{r.index}</td><td className="mono">{utcLabel(r.ms)}</td><td className="mono">{fmt(r.model[key], key)}</td><td className="mono">{fmt(r.base[key], key)}</td></tr>)}</tbody></table>
            }>
            <TimeChart height={300} label={`${def.name} per frame, model and baseline`} yTitle={`${def.label}${def.unit ? ` (${def.unit})` : ""}`}
              fmtY={(v) => (Math.abs(v) < 1 && def.digits > 2 ? v.toFixed(2) : String(Number(v.toFixed(2))))} zero={def.better === "lower"}
              selected={ctx.selected} onSelect={ctx.select}
              series={[
                { id: "m", label: ctx.source.modelName, role: "model", points: rows.map((r) => ({ key: r.index, x: r.ms, y: finite(r.model[key]) ? r.model[key]! : null })) },
                { id: "b", label: ctx.source.baselineName, role: "baseline", points: rows.map((r) => ({ key: r.index, x: r.ms, y: finite(r.base[key]) ? r.base[key]! : null })) },
              ]}
              tip={(k) => {
                const r = rows.find((x) => x.index === k)!;
                const o = outcome(r.model[key], r.base[key], def.better);
                return (<>
                  <div className="tip-h">{utcLabel(r.ms, true)} · frame {r.index}</div>
                  <TipRow role="model" label={ctx.source.modelName} value={fmt(r.model[key], key)} />
                  <TipRow role="baseline" label={ctx.source.baselineName} value={fmt(r.base[key], key)} />
                  <div className={`tip-foot o-${o}`}>{o === "model" ? "Model better here" : o === "baseline" ? "Baseline better here" : o === "tie" ? "About equal (within 0.5%)" : "Missing for one method"}</div>
                </>);
              }} />
            <SeriesLegend items={[{ role: "model", label: ctx.source.modelName }, { role: "baseline", label: ctx.source.baselineName }]} />
          </Figure>

          <section className="block">
            <div className="block-head"><h2>Definitions and run-level values</h2><p>Units and direction for every metric. Missing values are shown as missing, not as zero.</p></div>
            <div className="table-wrap">
              <table className="dt metrics-table" data-testid="metric-table">
                <thead><tr><th>Metric</th><th>Unit</th><th>Better</th><th className="r">{ctx.source.modelName}<span>validation mean</span></th><th className="r">{ctx.source.baselineName}<span>validation mean</span></th>{report && <th className="r">Report, model<span>{report.summary.n_samples} samples</span></th>}</tr></thead>
                <tbody>
                  {METRIC_ORDER.map((k) => {
                    const a = summarise(rows.map((r) => r.model[k])), b = summarise(rows.map((r) => r.base[k]));
                    const rep = report?.summary.overall.model?.[k];
                    return (
                      <tr key={k} aria-selected={k === key} onClick={() => !disabled[k] && setKey(k)} className={disabled[k] ? "off" : "clickable"}>
                        <td><b>{METRICS[k].label}</b><span className="def">{METRICS[k].definition}</span></td>
                        <td className="mono" data-label="Unit">{METRICS[k].unit || "—"}</td>
                        <td data-label="Better"><span className={`dir dir-${METRICS[k].better}`}>{METRICS[k].better === "lower" ? "↓ lower" : METRICS[k].better === "higher" ? "↑ higher" : "→ 0"}</span></td>
                        <td className="r mono" data-label={ctx.source.modelName}>{a.n ? fmt(a.mean, k, false) : <span className="na" title={disabled[k]}>not reported</span>}</td>
                        <td className="r mono" data-label={ctx.source.baselineName}>{b.n ? fmt(b.mean, k, false) : <span className="na">not reported</span>}</td>
                        {report && <td className="r mono" data-label="Report, model">{finite(rep) ? fmt(rep, k, false) : <span className="na">—</span>}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="fine">Validation means average per-frame values (each frame weighs the same). A report averages over its evaluation samples, which can be a different set of scenes, so the two columns need not agree.</p>
          </section>
        </>
      )}
    </>
  );
}
