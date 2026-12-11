import { CAVEATS, clearsZero, EXPERIMENTS, METHOD_POINTS, OUTCOMES, seedsClearing, type Experiment } from "./evidenceData";
import { useWidth } from "../research/charts";

const fmtSigned = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(3)}`;
const fmtTick = (v: number) => (v === 0 ? "0" : `${v > 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}`);

/** Per-seed MAE margins over Farnebäck, kelvin. Positive = the model is better. Filled = interval clears zero. */
function Forest({ experiments }: { experiments: Experiment[] }) {
  const [ref, w] = useWidth<HTMLDivElement>(640);
  const narrow = w < 520;
  const left = narrow ? 40 : 96, right = narrow ? 56 : 92, top = 44;
  const lo = -0.3, hi = 0.2;
  const X = (v: number) => left + ((v - lo) / (hi - lo)) * (w - left - right);
  const rowH = 30, groupH = narrow ? 64 : 46;
  let y = top;
  const groups = experiments.map((e) => { const g = { e, y, rows: e.seeds.map((s, i) => ({ s, y: y + groupH + i * rowH })) }; y += groupH + e.seeds.length * rowH + 14; return g; });
  const H = y + 44;
  const ticks = [-0.3, -0.2, -0.1, 0, 0.1, 0.2];
  return (
    <div className="forest" ref={ref} data-testid="forest">
      <svg width={w} height={H + 12} role="img" aria-label="Per-seed margin in mean absolute error over Farnebäck flow, in kelvin, for three recorded experiments. Positive means the model is better. Intervals clear zero for all three seeds in two experiments and one of three in the third.">
        <g className="fx">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={X(t)} x2={X(t)} y1={top - 10} y2={H - 34} className={t === 0 ? "f-zero" : "f-grid"} />
              <text x={X(t)} y={H - 16} textAnchor="middle">{fmtTick(t)}</text>
            </g>
          ))}
          <text className="f-axis" x={left} y={top - 22}>◀ Farnebäck better</text>
          <text className="f-axis f-axis-r" x={w - right} y={top - 22} textAnchor="end">model better ▶</text>
          <text className="f-axis" x={X(-0.05)} y={H + 6} textAnchor="middle">MAE margin (K), positive = model better</text>
        </g>
        {groups.map(({ e, y: gy, rows }) => (
          <g key={e.id}>
            <text className="f-group" x={0} y={gy + 12}>{e.label}</text>
            <text className={`f-verdict f-${e.verdict}`} x={narrow ? 0 : w} y={narrow ? gy + 31 : gy + 12} textAnchor={narrow ? "start" : "end"}>{e.verdict === "accepted" ? "✓" : "✕"} {e.verdictText}</text>
            <text className="f-sub" x={0} y={narrow ? gy + 49 : gy + 28}>{e.blocks} · {e.source}</text>
            {rows.map(({ s, y: ry }) => {
              const c = clearsZero(s);
              return (
                <g key={s.seed} className="f-row" tabIndex={0} role="img" aria-label={`${e.label}, seed ${s.seed}: margin ${fmtSigned(s.margin)} K, interval ${fmtSigned(s.lo)} to ${fmtSigned(s.hi)}, ${c ? "clear of zero" : "spans zero"}`}>
                  <text className="f-seed" x={0} y={ry + 4}>{narrow ? s.seed : `seed ${s.seed}`}</text>
                  <line pathLength={1} className={`f-ci ${c ? "f-ci-ok" : "f-ci-no"}`} x1={X(s.lo)} x2={X(s.hi)} y1={ry} y2={ry} />
                  <line className={`f-cap ${c ? "f-ci-ok" : "f-ci-no"}`} x1={X(s.lo)} x2={X(s.lo)} y1={ry - 4} y2={ry + 4} />
                  <line className={`f-cap ${c ? "f-ci-ok" : "f-ci-no"}`} x1={X(s.hi)} x2={X(s.hi)} y1={ry - 4} y2={ry + 4} />
                  {c ? <circle cx={X(s.margin)} cy={ry} r={4.8} className="f-pt f-pt-ok" /> : <circle cx={X(s.margin)} cy={ry} r={4.4} className="f-pt f-pt-no" />}
                  <text className="f-val" x={w - right + 10} y={ry + 4}>{fmtSigned(s.margin)}</text>
                  <title>{`seed ${s.seed}: ${fmtSigned(s.margin)} K [${fmtSigned(s.lo)}, ${fmtSigned(s.hi)}] · ${c ? "interval clears zero" : "interval spans zero"}`}</title>
                </g>
              );
            })}
          </g>
        ))}
      </svg>
      <div className="f-legend">
        <span><svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="4.8" className="f-pt-ok" /></svg>Interval clears zero</span>
        <span><svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="4.4" className="f-pt-no" /></svg>Interval spans zero</span>
        <span className="mono">bars: percentile block bootstrap</span>
      </div>
    </div>
  );
}

/** Headline counts, derived from the same records as the plot below. Nothing here is typed in by hand. */
function EvStats() {
  const seeds = EXPERIMENTS.flatMap((e) => e.seeds);
  const clear = seeds.filter(clearsZero).length;
  const acc = EXPERIMENTS.filter((e) => e.verdict === "accepted").length;
  const rej = EXPERIMENTS.length - acc;
  const items = [
    { v: EXPERIMENTS.length, k: "recorded experiments", n: "judged by the rule: clear zero in 2 of 3 seeds" },
    { v: `${acc} · ${rej}`, k: "accepted · rejected", n: "the rejection stays on record" },
    { v: `${clear} of ${seeds.length}`, k: "seeds clear zero", n: "mean absolute error, against Farnebäck" },
  ];
  return (
    <ul className="ev-stats rv" data-testid="ev-stats" aria-label="Summary of the recorded experiments">
      {items.map((i) => <li key={i.k}><b className="mono">{i.v}</b><span>{i.k}</span><em>{i.n}</em></li>)}
    </ul>
  );
}

export function Evidence() {
  return (
    <section id="evidence" className="evidence-sec" data-testid="evidence" aria-labelledby="ev-h">
      <div className="wrap">
        <header className="sec-head">
          <span className="eyebrow-l rv"><b className="mono">04</b>Evidence and research</span>
          <h2 id="ev-h" className="rv" style={{ ["--d" as string]: "60ms" }}>Claims are tested before the answer is known.</h2>
          <p className="lede rv" style={{ ["--d" as string]: "120ms" }}>The headline claims here were pre-registered, scored on held-out days or weeks, and kept on record whether they passed or not. Where something is weaker than that, it says so. The figures are the project's own written results, quoted with their source files.</p>
        </header>

        <EvStats />

        <div className="ev-grid">
          <ol className="mpoints rv">
            {METHOD_POINTS.map((m, i) => (
              <li key={m.title}><span className="mono">{String(i + 1).padStart(2, "0")}</span><div><h3>{m.title}</h3><p>{m.body}</p></div></li>
            ))}
          </ol>
          <figure className="ev-fig rv" style={{ ["--d" as string]: "100ms" }}>
            <figcaption className="ev-title">
              <h3>Does the model beat Farnebäck, in kelvin?</h3>
              <p>Margin in mean absolute error per seed, positive when the model is better. The pre-registered rule: intervals clear of zero in at least 2 of 3 seeds.</p>
            </figcaption>
            <Forest experiments={EXPERIMENTS} />
            <details className="ev-table">
              <summary>Per-seed values and sources</summary>
              <table>
                <thead><tr><th>Experiment</th><th>Seed</th><th className="r">Margin (K)</th><th className="r">Interval</th></tr></thead>
                <tbody>
                  {EXPERIMENTS.flatMap((e) => e.seeds.map((s) => (
                    <tr key={e.id + s.seed}><td>{e.label}<span className="mono src">{e.source}</span></td><td className="mono">{s.seed}</td><td className="r mono">{fmtSigned(s.margin)}</td><td className="r mono">[{fmtSigned(s.lo)}, {fmtSigned(s.hi)}]</td></tr>
                  )))}
                </tbody>
              </table>
            </details>
            <p className="ev-read" data-testid="ev-read">
              {(() => {
                const all = EXPERIMENTS.filter((e) => seedsClearing(e) === e.seeds.length);
                const rej = EXPERIMENTS.find((e) => e.verdict === "rejected");
                return <>{all.length} of {EXPERIMENTS.length} experiments clear zero on every seed.{rej ? <> The {rej.label} did not: {seedsClearing(rej)} of {rej.seeds.length} seeds clear zero, and the project recorded a rejection.</> : null}</>;
              })()}
            </p>
          </figure>
        </div>

        <div className="outcomes rv" data-testid="outcomes">
          <h3>Other outcomes on record</h3>
          <ul>
            {OUTCOMES.map((o) => (
              <li key={o.claim} data-tone={o.tone}>
                <div className="o-claim"><b>{o.claim}</b><span>{o.sensor}</span></div>
                <p className="o-result">{o.result}</p>
                <span className="mono o-src">{o.source}</span>
              </li>
            ))}
          </ul>
        </div>

        <aside className="caveats rv" data-testid="caveats" aria-label="What this evidence does not show">
          <h3>What this does not show</h3>
          <ul>{CAVEATS.map((c) => <li key={c}>{c}</li>)}</ul>
        </aside>
      </div>
    </section>
  );
}
