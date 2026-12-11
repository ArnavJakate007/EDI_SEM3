import { useEffect, useMemo, useRef, useState } from "react";
import type { MotionData } from "../../api/source";
import type { WindVector } from "../../api/types";
import { histogram, summarise } from "../../domain/metrics";
import { rose } from "../../domain/motion";
import { utcLabel } from "../../domain/time";
import { DistChart, Rose, SeriesLegend, Swatch, type Role } from "../charts";
import type { ResearchCtx } from "../useResearch";
import { ConsoleLink, Figure, SectionHead, Seg, Skeleton, Unavailable } from "../ui";

const ROLE: Record<string, Role> = { observed: "observed", model: "model", truth: "truth" };
const NAME: Record<string, string> = { observed: "Observed pair", model: "Model frame", truth: "Held-out truth" };

/** Vectors over the frame they were tracked from, arrows scaled to a stated reference speed. */
function Quiver({ ctx, from, sets, show, refSpeed }: { ctx: ResearchCtx; from: number; sets: MotionData["sets"]; show: Set<string>; refSpeed: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState<{ v: WindVector; label: string; x: number; y: number } | null>(null);
  useEffect(() => {
    let live = true;
    ctx.source.picture(ctx.run.run_id, from, "model").then((pic) => {
      const c = ref.current; if (!c || !live) return;
      c.width = pic.width; c.height = pic.height;
      const g = c.getContext("2d")!;
      g.drawImage(pic.source, 0, 0);
      g.fillStyle = "rgba(5,7,10,.38)"; g.fillRect(0, 0, c.width, c.height); // dim so arrows read
      setSize({ w: pic.width, h: pic.height });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [ctx.source, ctx.run.run_id, from]);
  const bbox = ctx.meta?.bbox;
  if (!bbox) return <Skeleton h={300} />;
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const W = size?.w ?? 100, H = size?.h ?? 75;
  const px = (lon: number) => ((lon - minLon) / (maxLon - minLon)) * W;
  const py = (lat: number) => ((maxLat - lat) / (maxLat - minLat)) * H;
  const scale = (W / 14) / refSpeed; // refSpeed m/s draws as 1/14 of the width
  return (
    <div className="quiver" style={{ aspectRatio: `${W} / ${H}` }} onPointerLeave={() => setHover(null)}>
      <canvas ref={ref} role="img" aria-label={`Frame ${from}, the start of the tracked pair`} />
      <svg viewBox={`0 0 ${W} ${H}`} aria-label="Motion vectors" role="img">
        <defs>
          {["observed", "model", "truth"].map((r) => (
            <marker key={r} id={`ah-${r}`} viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M0 0L8 4L0 8z" fill={`var(--${r === "observed" ? "obs" : r === "model" ? "syn" : "truth"})`} />
            </marker>
          ))}
        </defs>
        {sets.filter((s) => show.has(s.label)).map((s) => (
          <g key={s.label} className="draw-fade">
            {s.vectors.map((v, i) => {
              const x = px(v.lon), y = py(v.lat), dx = v.u * scale, dy = -v.v * scale;
              return (
                <g key={i} onPointerEnter={() => setHover({ v, label: s.label, x: (x / W) * 100, y: (y / H) * 100 })}>
                  <circle cx={x} cy={y} r={Math.max(4, W / 70)} fill="transparent" />
                  <line x1={x} y1={y} x2={x + dx} y2={y + dy} className={`qv qv-${s.role}`} markerEnd={`url(#ah-${s.role})`} vectorEffect="non-scaling-stroke" />
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <div className="q-ref"><svg width="64" height="10" aria-hidden="true"><line x1="2" y1="5" x2={2 + 56} y2="5" stroke="currentColor" strokeWidth="1.6" /></svg><span className="mono">{refSpeed} m/s</span></div>
      {hover && (
        <div className="tip" style={{ left: `min(calc(${hover.x}% + 14px), calc(100% - 210px))`, top: `calc(${hover.y}% + 10px)` }}>
          <div className="tip-h">{NAME[hover.label] ?? hover.label} · {hover.v.lat.toFixed(2)}°, {hover.v.lon.toFixed(2)}°</div>
          <div className="tip-row"><i /><span>Apparent speed</span><b>{hover.v.speed.toFixed(1)} m/s</b></div>
          <div className="tip-row"><i /><span>From bearing</span><b>{hover.v.direction.toFixed(0)}°</b></div>
          <div className="tip-row"><i /><span>u, v</span><b>{hover.v.u.toFixed(1)}, {hover.v.v.toFixed(1)}</b></div>
        </div>
      )}
    </div>
  );
}

/** RMS vector difference between two sets at the same tile positions. */
function agreement(a: WindVector[], b: WindVector[]): { n: number; rmse: number; speedBias: number } | null {
  const key = (v: WindVector) => `${v.lat.toFixed(3)},${v.lon.toFixed(3)}`;
  const mb = new Map(b.map((v) => [key(v), v]));
  let n = 0, sq = 0, sb = 0;
  for (const v of a) { const w = mb.get(key(v)); if (!w) continue; n++; sq += (v.u - w.u) ** 2 + (v.v - w.v) ** 2; sb += v.speed - w.speed; }
  return n ? { n, rmse: Math.sqrt(sq / n), speedBias: sb / n } : null;
}

export function Motion({ ctx }: { ctx: ResearchCtx }) {
  const syn = ctx.manifest.frames.filter((f) => f.synthetic);
  const frame = ctx.selected !== null && ctx.manifest.frames[ctx.selected]?.synthetic ? ctx.selected : syn[Math.floor(syn.length / 2)]?.index ?? null;
  const [data, setData] = useState<{ index: number; d: MotionData | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [show, setShow] = useState<Set<string>>(new Set(["observed"]));
  const [pick, setPick] = useState<"all" | "observed" | "model" | "truth">("observed");

  useEffect(() => {
    if (frame === null) return;
    let live = true;
    setErr(null);
    ctx.source.motion(ctx.run.run_id, frame).then((d) => live && setData({ index: frame, d })).catch((e) => live && setErr(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, [ctx.source, ctx.run.run_id, frame]);
  useEffect(() => { setShow(pick === "all" ? new Set(["observed", "model", "truth"]) : new Set([pick])); }, [pick]);

  const d = data?.index === frame ? data.d : undefined;
  const stats = useMemo(() => d?.sets.map((s) => ({ s, sum: summarise(s.vectors.map((v) => v.speed)) })) ?? [], [d]);
  const maxSpeed = Math.max(1, ...stats.map((x) => x.sum.max ?? 0));
  const refSpeed = maxSpeed > 30 ? 20 : maxSpeed > 12 ? 10 : 5;
  // Speed axis covers the shown sets (95th percentile, so one wild match does not squash the rest).
  const shownSpeeds = d?.sets.filter((s) => show.has(s.label)).flatMap((s) => s.vectors.map((v) => v.speed)).sort((a, b) => a - b) ?? [];
  const p95 = shownSpeeds.length ? shownSpeeds[Math.floor(0.95 * (shownSpeeds.length - 1))] : 20;
  const speedHi = Math.max(10, Math.ceil((p95 * 1.15) / 10) * 10);
  const obs = d?.sets.find((s) => s.role === "observed"), mdl = d?.sets.find((s) => s.role === "model"), tru = d?.sets.find((s) => s.role === "truth");
  const agreeModel = mdl && tru ? agreement(mdl.vectors, tru.vectors) : null;
  const agreeObs = obs && tru ? agreement(obs.vectors, tru.vectors) : null;

  return (
    <>
      <SectionHead n="06" title="Motion analysis" lede={<>How cloud features moved between frames, tracked as image displacement and converted to an apparent speed on the run's grid. This is <b>image motion</b>: cloud tops can move differently from the air, and nothing here is a validated wind measurement unless it is scored against an operational wind product.</>} />
      {frame === null ? (
        <Unavailable title="No synthetic frames" why="Motion is compared for synthetic frames, between the observations that bracket them. This run has none." />
      ) : (
        <>
          <div className="toolbar">
            <label className="fsel">
              <span>Synthetic frame</span>
              <select value={frame} onChange={(e) => ctx.select(Number(e.target.value))} data-testid="motion-frame">
                {syn.map((f) => <option key={f.index} value={f.index}>{f.index} · {utcLabel(Date.parse(f.timestamp))}</option>)}
              </select>
            </label>
            <Seg label="Vector set" value={pick} onChange={setPick} options={[{ id: "observed", label: "Observed pair" }, { id: "model", label: "Model frame" }, ...(tru ? [{ id: "truth" as const, label: "Truth" }] : []), { id: "all", label: "All" }]} />
            <ConsoleLink run={ctx.run.run_id} index={frame} />
          </div>
          {err ? <Unavailable title="Motion could not be derived" why={err} /> : d === undefined ? <Skeleton h={380} /> : d === null ? (
            <Unavailable id="unavailable-motion" title="No motion product for this frame"
              why="The backend derives motion per synthetic frame from the run's NetCDF product. It returned nothing for this frame, so no vectors are drawn rather than estimated ones."
              needs={[<><span className="mono">/api/runs/{"{id}"}/frames/{"{i}"}/amv</span> needs the run's output NetCDF.</>, <>Scoring against measured winds needs a NOAA ABI-L2-DMWF granule within the time window (<span className="mono">scripts/fetch_dmw.py</span>).</>]} />
          ) : (
            <div className="motion-grid">
              <Figure id="fig-quiver" title={<>Motion vectors · frame {d.bracket[0]} → {d.bracket[1]}</>}
                caption={<>Arrows point where features moved; length is apparent speed against the {refSpeed} m/s reference. <Swatch role="observed" /> between the two observations, <Swatch role="model" /> first observation to the model frame{tru ? <>, <Swatch role="truth" /> first observation to the held-out truth</> : null}. Tiles without trackable texture are skipped.</>}
                source={`Method: ${d.method}.`}>
                <Quiver ctx={ctx} from={d.bracket[0]} sets={d.sets} show={show} refSpeed={refSpeed} />
              </Figure>
              <div className="motion-side">
                <section className="block">
                  <div className="block-head"><h2>Direction</h2><p>Bearing motion goes towards, count per 22.5° sector.</p></div>
                  <div className="rose-wrap">
                    <Rose sets={d.sets.filter((s) => show.has(s.label)).map((s) => ({ role: ROLE[s.role], label: NAME[s.label] ?? s.label, counts: rose(s.vectors) }))} />
                  </div>
                </section>
                <section className="block">
                  <table className="dt compact" data-testid="motion-stats">
                    <thead><tr><th>Set</th><th className="r">Vectors</th><th className="r">Mean</th><th className="r">Max</th></tr></thead>
                    <tbody>{stats.map(({ s, sum }) => <tr key={s.label}><td><Swatch role={ROLE[s.role]} />{NAME[s.label] ?? s.label}</td><td className="r mono">{s.vectors.length}</td><td className="r mono">{sum.mean?.toFixed(1) ?? "—"} m/s</td><td className="r mono">{sum.max?.toFixed(1) ?? "—"}</td></tr>)}</tbody>
                  </table>
                  {(agreeModel || agreeObs) && (
                    <div className="agree">
                      <h4>Agreement with motion in the held-out truth</h4>
                      {agreeModel && <p><Swatch role="model" />Model frame: vector RMS difference <b className="mono">{agreeModel.rmse.toFixed(2)} m/s</b> over {agreeModel.n} tiles</p>}
                      {agreeObs && <p><Swatch role="observed" />Observed pair: <b className="mono">{agreeObs.rmse.toFixed(2)} m/s</b> over {agreeObs.n} tiles</p>}
                      <p className="fine">Both sides are image motion, so this measures whether the synthetic frame moves clouds like the real one did. It is not a wind error.</p>
                    </div>
                  )}
                </section>
              </div>
              <Figure id="fig-speed" title="Apparent speed distribution" source={`Share of tracked tiles per ${(speedHi / 20).toFixed(speedHi < 40 ? 1 : 0)} m/s bin, range 0–${speedHi} m/s.`}>
                <DistChart of="tracked tiles" label="Distribution of apparent motion speed" xTitle="Apparent speed (m/s)" fmtX={(v) => `${v}`} height={190}
                  edges={histogram([], 0, speedHi, 20).edges}
                  series={d.sets.filter((s) => show.has(s.label)).map((s) => { const h = histogram(s.vectors.map((v) => v.speed), 0, speedHi, 20); return { id: s.label, label: NAME[s.label] ?? s.label, role: ROLE[s.role], counts: h.counts, total: h.total }; })} />
                <SeriesLegend items={d.sets.filter((s) => show.has(s.label)).map((s) => ({ role: ROLE[s.role], label: NAME[s.label] ?? s.label }))} />
              </Figure>
              <section className="block limits" data-testid="motion-limits">
                <div className="block-head"><h2>Interpretation and limits</h2></div>
                <ul>
                  <li><b>Image motion is not wind.</b> It tracks brightness-temperature features. Growing or decaying convection shifts features without moving air, and cloud height sets which level is being tracked.</li>
                  {d.reference ? (
                    <li><b>Reference:</b> {d.reference.product}, {d.reference.count} winds{d.reference.note ? ` (${d.reference.note})` : ""}. {d.sets.some((s) => s.comparison) ? "Scores against it are in the table below." : ""}</li>
                  ) : (
                    <li><b>No measured-wind reference.</b> Nothing here has been scored against an operational wind product, so no wind accuracy is claimed.</li>
                  )}
                  {d.notes.map((n, i) => <li key={i}>{n}</li>)}
                  <li>Direction uses the meteorological convention in the tooltips (bearing the motion comes <i>from</i>); the rose shows where it goes, which reads more naturally on a map.</li>
                </ul>
                {d.sets.some((s) => s.comparison) && (
                  <table className="dt compact">
                    <thead><tr><th>Set vs reference</th><th className="r">Matched</th><th className="r">Speed bias</th><th className="r">Speed MAE</th><th className="r">Dir. MAE</th><th className="r">Vector RMSE</th></tr></thead>
                    <tbody>{d.sets.filter((s) => s.comparison).map((s) => <tr key={s.label}><td>{NAME[s.label] ?? s.label}</td><td className="r mono">{s.comparison!.matched}/{s.comparison!.derived}</td><td className="r mono">{s.comparison!.speed_bias?.toFixed(2) ?? "—"}</td><td className="r mono">{s.comparison!.speed_mae?.toFixed(2) ?? "—"}</td><td className="r mono">{s.comparison!.direction_mae?.toFixed(1) ?? "—"}°</td><td className="r mono">{s.comparison!.vector_rmse?.toFixed(2) ?? "—"}</td></tr>)}</tbody>
                  </table>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}
