import { useEffect, useMemo, useRef, useState } from "react";
import { colorize, cssGradient } from "../../domain/colormap";
import { errorStats, type Field } from "../../domain/field";
import { finite, fmt, histogram, hotspots, margin, outcome, quantile, summarise, type Tile } from "../../domain/metrics";
import { pixelToLatLon } from "../../domain/view";
import { utcLabel } from "../../domain/time";
import { DistChart, SeriesLegend, Swatch, TimeChart, TipRow } from "../charts";
import type { ResearchCtx } from "../useResearch";
import { ConsoleLink, Figure, SectionHead, Seg, Skeleton } from "../ui";
import { noValidation } from "./Metrics";

type Fields = { truth: Field; model: Field; base: Field | null };

function absErr(a: Field, b: Field): Float32Array {
  const out = new Float32Array(a.data.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.abs(a.data[i] - b.data[i]);
  return out;
}

function ErrorMap({ err, w, h, tiles, active, onTile }: { err: Float32Array; w: number; h: number; tiles: Tile[]; active: number | null; onTile: (i: number | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    c.width = w; c.height = h;
    c.getContext("2d")!.putImageData(new ImageData(colorize(err, "abs") as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  }, [err, w, h]);
  return (
    <div className="emap" style={{ aspectRatio: `${w} / ${h}` }}>
      <canvas ref={ref} role="img" aria-label="Absolute error map" />
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
        {tiles.map((t, i) => (
          <g key={i} className={`hs${active === i ? " on" : ""}`} onPointerEnter={() => onTile(i)} onPointerLeave={() => onTile(null)}>
            <rect x={t.x0 + 0.5} y={t.y0 + 0.5} width={t.x1 - t.x0 - 1} height={t.y1 - t.y0 - 1} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
      {tiles.map((t, i) => <span key={i} className={`hs-n${active === i ? " on" : ""}`} style={{ left: `${((t.x0 + 3) / w) * 100}%`, top: `${((t.y0 + 3) / h) * 100}%` }}>{i + 1}</span>)}
    </div>
  );
}

export function Errors({ ctx }: { ctx: ResearchCtx }) {
  const rows = ctx.rows;
  const worst = useMemo(() => [...rows].filter((r) => finite(r.model.mae)).sort((a, b) => b.model.mae! - a.model.mae!), [rows]);
  const frame = ctx.selected !== null && rows.some((r) => r.index === ctx.selected) ? ctx.selected : worst[0]?.index ?? null;
  const [fields, setFields] = useState<{ index: number; f: Fields } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [which, setWhich] = useState<"model" | "base">("model");
  const [tile, setTile] = useState<number | null>(null);

  useEffect(() => {
    if (frame === null) return;
    let live = true;
    setFailed(null);
    Promise.all(["truth", "model", "farneback"].map((k) => ctx.source.field(ctx.run.run_id, frame, k as "truth")))
      .then(([truth, model, base]) => {
        if (!live) return;
        if (!truth || !model) { setFailed("This frame has no truth field to compare against."); return; }
        setFields({ index: frame, f: { truth, model, base } });
      })
      .catch((e) => live && setFailed(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [ctx.source, ctx.run.run_id, frame]);

  const derived = useMemo(() => {
    if (!fields) return null;
    const { truth, model, base } = fields.f;
    const em = absErr(model, truth), eb = base ? absErr(base, truth) : null;
    const err = which === "base" && eb ? eb : em;
    return {
      em, eb, err,
      sm: errorStats(model, truth), sb: base ? errorStats(base, truth) : null,
      p95m: quantile(em, 0.95), p95b: eb ? quantile(eb, 0.95) : NaN,
      hm: histogram(em, 0, 10, 40), hb: eb ? histogram(eb, 0, 10, 40) : null,
      tiles: hotspots(err, truth.width, truth.height, Math.max(16, Math.round(truth.width / 9))).slice(0, 5),
      w: truth.width, h: truth.height,
    };
  }, [fields, which]);

  const flags = new Set(rows.filter((r) => outcome(r.model.mae, r.base.mae, "lower") === "baseline").map((r) => r.index));
  const problems = useMemo(() => {
    const out = new Map<number, string[]>();
    worst.slice(0, 3).forEach((r) => out.set(r.index, ["highest MAE"]));
    for (const r of rows) if (flags.has(r.index)) out.set(r.index, [...(out.get(r.index) ?? []), "baseline better"]);
    return [...out.entries()].map(([index, why]) => ({ row: rows.find((r) => r.index === index)!, why })).sort((a, b) => (b.row.model.mae ?? 0) - (a.row.model.mae ?? 0));
  }, [rows, worst]); // eslint-disable-line react-hooks/exhaustive-deps
  const mae = summarise(rows.map((r) => r.model.mae));

  const head = <SectionHead n="05" title="Error analysis" lede={<>Where and when the prediction misses. Per-frame error trends flag the frames worth opening; the spatial view reads the raw kelvin fields of one frame to show where in the scene its error sits.</>} />;
  if (rows.length === 0) return <>{head}{noValidation(ctx, "error analysis")}</>;

  return (
    <>
      {head}
      <div className="err-top">
        <Figure id="fig-err-trend" title="MAE per frame"
          caption={<>Ringed points are frames where the baseline beat the model on MAE. Mean model MAE {mae.mean?.toFixed(2)} K over {mae.n} frames. Click a frame to analyse it below.</>}
          source={ctx.demo ? "Source: demo validation." : "Source: /validation."}>
          <TimeChart label="MAE per frame with problem frames flagged" yTitle="MAE (K)" fmtY={(v) => String(Number(v.toFixed(2)))} zero height={240}
            selected={frame} onSelect={ctx.select} flags={flags}
            series={[
              { id: "m", label: ctx.source.modelName, role: "model", points: rows.map((r) => ({ key: r.index, x: r.ms, y: r.model.mae ?? null })) },
              { id: "b", label: ctx.source.baselineName, role: "baseline", points: rows.map((r) => ({ key: r.index, x: r.ms, y: r.base.mae ?? null })) },
            ]}
            tip={(k) => { const r = rows.find((x) => x.index === k)!; return (<>
              <div className="tip-h">{utcLabel(r.ms, true)} · frame {r.index}</div>
              <TipRow role="model" label={ctx.source.modelName} value={fmt(r.model.mae, "mae")} />
              <TipRow role="baseline" label={ctx.source.baselineName} value={fmt(r.base.mae, "mae")} />
              {flags.has(k) && <div className="tip-foot o-baseline">Baseline better on this frame</div>}
            </>); }} />
          <SeriesLegend items={[{ role: "model", label: ctx.source.modelName }, { role: "baseline", label: ctx.source.baselineName }]} />
        </Figure>
        <section className="block problems" data-testid="problem-frames">
          <div className="block-head"><h2>Frames to inspect</h2><p>The three highest-MAE frames and every frame the baseline won.</p></div>
          <ol>
            {problems.map(({ row, why }) => (
              <li key={row.index} aria-current={row.index === frame ? "true" : undefined}>
                <button className="pf" onClick={() => ctx.select(row.index)}>
                  <span className="mono t">{utcLabel(row.ms)}</span>
                  <span className="mono v">{fmt(row.model.mae, "mae")}</span>
                  <span className="why">{why.map((w) => <em key={w} className={w === "baseline better" ? "w-base" : "w-hi"}>{w}</em>)}</span>
                </button>
                <ConsoleLink run={ctx.run.run_id} index={row.index} mode="error" className="go sm"><span className="sr">Open frame {row.index} in Console</span></ConsoleLink>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="block deep" data-testid="frame-deep-dive">
        <div className="block-head row">
          <div>
            <h2>Frame <span className="mono">{frame}</span> · {frame !== null ? utcLabel(Date.parse(ctx.manifest.frames[frame].timestamp), true) : ""}</h2>
            <p>Computed in the browser from the raw fields (<span className="mono">/field/truth</span>, <span className="mono">/model</span>, <span className="mono">/farneback</span>).{ctx.demo ? " Demo fields." : ""}</p>
          </div>
          <div className="row-gap">
            <Seg label="Error of" value={which} onChange={setWhich} options={[{ id: "model", label: "Model" }, { id: "base", label: "Baseline" }]} disabled={derived?.eb ? undefined : { base: "No baseline field for this frame" }} />
            {frame !== null && <ConsoleLink run={ctx.run.run_id} index={frame} mode="error" />}
          </div>
        </div>
        {failed ? <p className="fine">{failed}</p> : !derived || fields?.index !== frame ? <Skeleton h={340} /> : (
          <div className="deep-grid">
            <div className="deep-map">
              <ErrorMap err={derived.err} w={derived.w} h={derived.h} tiles={derived.tiles} active={tile} onTile={setTile} />
              <div className="scale-bar"><span className="mono">0</span><i style={{ background: cssGradient("abs", "to right") }} /><span className="mono">≥10 K</span><em>|{which === "model" ? "model" : "baseline"} − truth|</em></div>
            </div>
            <div className="deep-side">
              <table className="dt compact">
                <thead><tr><th>This frame</th><th className="r"><Swatch role="model" />Model</th><th className="r"><Swatch role="baseline" />Baseline</th></tr></thead>
                <tbody>
                  <tr><td>MAE</td><td className="r mono">{fmt(derived.sm.mae, "mae")}</td><td className="r mono">{fmt(derived.sb?.mae, "mae")}</td></tr>
                  <tr><td>RMSE</td><td className="r mono">{fmt(derived.sm.rmse, "rmse")}</td><td className="r mono">{fmt(derived.sb?.rmse, "rmse")}</td></tr>
                  <tr><td>Bias <span className="def">pred − truth</span></td><td className="r mono">{fmt(derived.sm.bias, "bias")}</td><td className="r mono">{fmt(derived.sb?.bias, "bias")}</td></tr>
                  <tr><td>95th pct |error|</td><td className="r mono">{fmt(derived.p95m, "mae")}</td><td className="r mono">{fmt(derived.p95b, "mae")}</td></tr>
                  <tr><td>Pixels</td><td className="r mono">{derived.sm.n.toLocaleString()}</td><td className="r mono">{derived.sb ? derived.sb.n.toLocaleString() : "—"}</td></tr>
                </tbody>
              </table>
              <div className="hot" data-testid="hotspots">
                <h4>Hotspots <span>worst tiles of the {which === "model" ? "model" : "baseline"} error</span></h4>
                <ol>
                  {derived.tiles.map((t, i) => {
                    const ll = ctx.meta ? pixelToLatLon(ctx.meta.bbox, { w: derived.w, h: derived.h }, (t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2) : null;
                    return (
                      <li key={i} onPointerEnter={() => setTile(i)} onPointerLeave={() => setTile(null)} className={tile === i ? "on" : ""}>
                        <span className="hs-i">{i + 1}</span>
                        <span className="mono">{ll ? `${ll[0].toFixed(1)}°, ${ll[1].toFixed(1)}°` : `px ${t.x0},${t.y0}`}</span>
                        <b className="mono">{t.mae.toFixed(2)} K</b>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
            <div className="deep-dist">
              <h4>Error distribution <span className="fine">cumulative: share of pixels within x kelvin of truth. Higher and further left is better.</span></h4>
              <DistChart cumulative label="Cumulative distribution of absolute error per pixel" xTitle="|error| (K)" fmtX={(v) => `${v}`} height={210} edges={derived.hm.edges}
                series={[
                  { id: "m", label: ctx.source.modelName, role: "model", counts: derived.hm.counts, total: derived.hm.total },
                  ...(derived.hb ? [{ id: "b", label: ctx.source.baselineName, role: "baseline" as const, counts: derived.hb.counts, total: derived.hb.total }] : []),
                ]} />
              <p className="fine">
                <Swatch role="model" /> model · <Swatch role="baseline" /> baseline. Pixels above 10 K: {derived.hm.overflow.toLocaleString()} model{derived.hb ? `, ${derived.hb.overflow.toLocaleString()} baseline` : ""}; they are why the curves stop short of 100%.
                {" "}MAE advantage on this frame: {(() => { const m = margin(derived.sm.mae, derived.sb?.mae, "lower"); return m === null ? "—" : `${m > 0 ? "model" : "baseline"} by ${Math.abs(m).toFixed(2)} K`; })()}.
              </p>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
