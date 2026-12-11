import { useState } from "react";
import type { HeadToHeadVerdict } from "../../api/types";
import { availableMetrics, finite, fmt, margin, METRICS, outcome, summarise, tally, verdictWords, type MetricKey, type Outcome } from "../../domain/metrics";
import { utcLabel } from "../../domain/time";
import { MarginChart, Swatch, TipRow } from "../charts";
import type { ResearchCtx } from "../useResearch";
import { ConsoleLink, Figure, SectionHead, Seg, Skeleton, Unavailable } from "../ui";
import { noValidation } from "./Metrics";

function AdvWord({ o, m, unit, modelName, baseName }: { o: Outcome; m: number | null; unit: string; modelName: string; baseName: string }) {
  if (o === "missing" || m === null) return <span className="adv adv-missing">— not comparable</span>;
  if (o === "tie") return <span className="adv adv-tie">= about equal</span>;
  const who = o === "model" ? modelName : baseName;
  return <span className={`adv adv-${o}`}>{o === "model" ? "▲" : "▼"} {who} by {Math.abs(m) < 0.01 ? Math.abs(m).toExponential(1) : Math.abs(m).toFixed(Math.abs(m) < 1 ? 3 : 2)}{unit ? ` ${unit}` : ""}</span>;
}

function TallyBar({ t }: { t: { model: number; baseline: number; tie: number } }) {
  const n = t.model + t.baseline + t.tie || 1;
  return (
    <div className="tally" aria-label={`model better on ${t.model}, baseline better on ${t.baseline}, about equal on ${t.tie}`}>
      <div className="tally-bar">
        {t.model > 0 && <i className="tb-model" style={{ flexGrow: t.model }} />}
        {t.tie > 0 && <i className="tb-tie" style={{ flexGrow: t.tie }} />}
        {t.baseline > 0 && <i className="tb-base" style={{ flexGrow: t.baseline }} />}
      </div>
      <span className="mono">▲{t.model} · ={t.tie} · ▼{t.baseline}<em>/{n}</em></span>
    </div>
  );
}

const CATS = ["clear", "stratiform", "convective", "cyclonic"];

function CategoryVerdicts({ ctx }: { ctx: ResearchCtx }) {
  const h = ctx.h2h;
  const metrics = h.state === "ready" ? Object.keys(h.value.by_metric ?? { [h.value.metric]: h.value }) : [];
  const [metric, setMetric] = useState<string>("");
  if (h.state === "loading") return <Skeleton h={200} />;
  if (h.state !== "ready") {
    return (
      <Unavailable id="unavailable-h2h" title="No category verdict for this run"
        why={h.state === "error" ? h.message : "The per-category verdict comes from report.json, written by sattsr evaluate. This run has no report, so only the per-frame comparison above is available."}
        needs={[<>Run <span className="mono">sattsr evaluate</span> for this run; the backend then serves <span className="mono">/api/runs/{"{id}"}/head-to-head</span>.</>]} />
    );
  }
  const active = metric || h.value.metric;
  const v: HeadToHeadVerdict = h.value.by_metric?.[active] ?? h.value;
  const def = METRICS[active as MetricKey];
  const unit = def?.unit ?? "";
  const ext = Math.max(1e-9, ...Object.values(v.by_category).map((c) => Math.abs(c.margin_vs_farneback ?? 0)));
  return (
    <section className="block" data-testid="category-verdicts">
      <div className="block-head row">
        <div>
          <h2>Verdict by event category</h2>
          <p>The backend's own decision, per category. Its default verdict metric is <b className="mono">{h.value.metric.toUpperCase()}</b>; the answer differs between metrics, so all are shown.</p>
        </div>
        <Seg label="Verdict metric" value={active} onChange={setMetric} options={metrics.map((k) => ({ id: k, label: (METRICS[k as MetricKey]?.label ?? k).toUpperCase() }))} />
      </div>
      <div className="cats">
        {CATS.map((c) => {
          const row = v.by_category[c];
          if (!row) return <div key={c} className="cat off"><span className="cat-name">{c}</span><span className="fine">no samples</span></div>;
          const o: Outcome = row.beats_farneback === null ? "missing" : row.beats_farneback ? "model" : "baseline";
          const w = row.margin_vs_farneback === null ? 0 : (Math.abs(row.margin_vs_farneback) / ext) * 50;
          return (
            <div key={c} className="cat">
              <span className="cat-name">{c}<em className="mono">n = {row.n}</em></span>
              <div className="cat-bar" aria-hidden="true">
                <i className="mid" />
                {row.margin_vs_farneback !== null && <i className={`cb cb-${o}`} style={{ width: `${w}%`, [row.margin_vs_farneback >= 0 ? "left" : "right"]: "50%" } as React.CSSProperties} />}
              </div>
              <span className="cat-vals mono">{fmt(row.model, active as MetricKey, false)} vs {fmt(row.farneback, active as MetricKey, false)}{unit ? ` ${unit}` : ""}</span>
              <AdvWord o={o} m={row.margin_vs_farneback} unit={unit} modelName="model" baseName={ctx.demo ? "baseline" : "Farnebäck"} />
              {row.n < 5 && <span className="caution">n &lt; 5: treat as anecdote</span>}
            </div>
          );
        })}
      </div>
      <p className="fine">
        Pooled over all samples: {v.pooled_beats_farneback === null ? "not decidable" : v.pooled_beats_farneback ? "model ahead" : `${ctx.demo ? "baseline" : "Farnebäck"} ahead`} on {active.toUpperCase()}
        {v.pooled_margin_vs_farneback !== null ? ` (margin ${v.pooled_margin_vs_farneback.toFixed(3)}${unit ? ` ${unit}` : ""}, positive = model better)` : ""}.
        Categories won: {v.categories_won.length ? v.categories_won.join(", ") : "none"}. No confidence interval is attached to these margins.
        {ctx.report.state === "ready" && ctx.report.value.category_disclaimer ? ` ${ctx.report.value.category_disclaimer}` : ""}
      </p>
    </section>
  );
}

export function HeadToHead({ ctx }: { ctx: ResearchCtx }) {
  const rows = ctx.rows;
  const have = availableMetrics(rows).filter((k) => k !== "bias");
  const [key, setKey] = useState<MetricKey>("mae");
  const def = METRICS[key];
  const mName = ctx.source.modelName, bName = ctx.source.baselineName;

  return (
    <>
      <SectionHead n="03" title="Head-to-head" lede={<>{mName} against {bName}, metric by metric. Direction is applied per metric: lower wins for error metrics, higher wins for quality metrics. No overall winner is declared; each row says what the frames support and nothing more.</>}>
        <div className="legend-col">
          <span><i className="lg lg-model" />▲ model better</span>
          <span><i className="lg lg-base" />▼ baseline better</span>
          <span><i className="lg lg-tie" />= within 0.5%</span>
        </div>
      </SectionHead>
      {rows.length === 0 ? noValidation(ctx, "head-to-head comparison") : (
        <>
          <div className="versus" data-testid="versus">
            <div className="vs-model"><span><Swatch role="model" />Model</span><b>{mName}</b></div>
            <i aria-hidden="true">vs</i>
            <div className="vs-base"><span><Swatch role="baseline" />Baseline</span><b>{bName}</b></div>
          </div>

          <section className="block">
            <div className="table-wrap">
              <table className="dt h2h" data-testid="h2h-table">
                <thead><tr><th>Metric</th><th className="r"><Swatch role="model" />{mName}</th><th className="r"><Swatch role="baseline" />{bName}</th><th className="r">Model − baseline</th><th>Advantage (run mean)</th><th>Frames won</th><th>What the frames support</th></tr></thead>
                <tbody>
                  {have.map((k) => {
                    const d = METRICS[k];
                    const a = summarise(rows.map((r) => r.model[k])).mean, b = summarise(rows.map((r) => r.base[k])).mean;
                    const o = outcome(a, b, d.better), mg = margin(a, b, d.better), t = tally(rows, k);
                    const vw = verdictWords(t, o, "Model", "Baseline");
                    return (
                      <tr key={k} aria-selected={k === key} className="clickable" onClick={() => setKey(k)}>
                        <td><b>{d.label}</b><span className="def">{d.better === "lower" ? "↓ lower wins" : "↑ higher wins"}</span></td>
                        <td className="r mono" data-label={mName}>{fmt(a, k, false)}</td>
                        <td className="r mono" data-label={bName}>{fmt(b, k, false)}</td>
                        <td className="r mono" data-label="Model − baseline">{finite(a) && finite(b) ? `${a - b >= 0 ? "+" : "−"}${Math.abs(a - b).toFixed(d.digits)}` : "—"}</td>
                        <td data-label="Advantage"><AdvWord o={o} m={mg} unit={d.unit} modelName="model" baseName="baseline" /></td>
                        <td data-label="Frames won"><TallyBar t={t} /></td>
                        <td className={`vw vw-${vw.tone}`}>{vw.text}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="fine">"Frames won" counts held-out frames only. A lead is named only when at least 70% of five or more frames agree with the run mean{ctx.demo ? ". Demo stand-ins: these rows say nothing about SatTSR" : ""}.</p>
          </section>

          <Figure id="fig-margin" title={<>Per-frame advantage · {def.label}</>}
            actions={<Seg label="Margin metric" value={key} onChange={setKey} options={have.map((k) => ({ id: k, label: METRICS[k].label }))} />}
            caption={<>Bar height is the advantage on {def.label}{def.unit ? ` in ${def.unit}` : ""}, signed so up always means the model did better on that frame, whichever direction the metric runs. Click a bar to select the frame.</>}
            source={ctx.demo ? "Source: demo validation (browser-computed)." : "Source: /api/runs/{id}/validation."}
            table={<table className="dt"><thead><tr><th>Frame</th><th>Time</th><th className="r">Advantage</th><th>Better</th></tr></thead><tbody>{rows.map((r) => {
              const mg = margin(r.model[key], r.base[key], def.better), o = outcome(r.model[key], r.base[key], def.better);
              return <tr key={r.index}><td className="mono">{r.index}</td><td className="mono">{utcLabel(r.ms)}</td><td className="r mono">{mg === null ? "—" : mg.toFixed(def.digits)}</td><td>{o}</td></tr>;
            })}</tbody></table>}>
            <MarginChart label={`Per-frame ${def.label} advantage`} yTitle={`Advantage (${def.unit || def.label})`} fmtY={(v) => (v > 0 ? `+${Number(v.toFixed(3))}` : String(Number(v.toFixed(3))))}
              modelName="Model" baseName="Baseline" selected={ctx.selected} onSelect={ctx.select}
              rows={rows.map((r) => ({ key: r.index, x: r.ms, margin: margin(r.model[key], r.base[key], def.better), outcome: outcome(r.model[key], r.base[key], def.better) }))}
              tip={(k) => {
                const r = rows.find((x) => x.index === k)!;
                const o = outcome(r.model[key], r.base[key], def.better), mg = margin(r.model[key], r.base[key], def.better);
                return (<>
                  <div className="tip-h">{utcLabel(r.ms, true)} · frame {r.index}</div>
                  <TipRow role="model" label={mName} value={fmt(r.model[key], key)} />
                  <TipRow role="baseline" label={bName} value={fmt(r.base[key], key)} />
                  <div className={`tip-foot o-${o}`}><AdvWord o={o} m={mg} unit={def.unit} modelName="model" baseName="baseline" /></div>
                </>);
              }} />
          </Figure>
          {ctx.selected !== null && rows.some((r) => r.index === ctx.selected) && (
            <div className="sel-bar"><span>Selected: frame <b className="mono">{ctx.selected}</b></span><ConsoleLink run={ctx.run.run_id} index={ctx.selected} mode="compare">Compare it in the Console</ConsoleLink></div>
          )}
        </>
      )}
      <CategoryVerdicts ctx={ctx} />
    </>
  );
}
