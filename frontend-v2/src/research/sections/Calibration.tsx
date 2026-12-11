import { useEffect, useState } from "react";
import { calibration, finite, summarise } from "../../domain/metrics";
import { utcLabel } from "../../domain/time";
import { Num, ReliabilityChart, Swatch, TipRow } from "../charts";
import type { ResearchCtx } from "../useResearch";
import { ConsoleLink, Figure, SectionHead, Skeleton, Unavailable } from "../ui";

type FrameSigma = { index: number; ms: number; sigma: number; rmse: number };

/** Mean predicted σ per held-out frame, from the variance field (one field download per frame). */
function useFrameSigma(ctx: ResearchCtx, enabled: boolean) {
  const [state, setState] = useState<{ done: number; total: number; rows: FrameSigma[] } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const rows = ctx.rows.filter((r) => finite(r.model.rmse));
    setState({ done: 0, total: rows.length, rows: [] });
    (async () => {
      const out: FrameSigma[] = [];
      for (const r of rows) {
        const v = await ctx.source.field(ctx.run.run_id, r.index, "variance").catch(() => null);
        if (!live) return;
        if (v) {
          let s = 0, n = 0;
          for (let i = 0; i < v.data.length; i += 3) { const x = v.data[i]; if (Number.isFinite(x) && x >= 0) { s += Math.sqrt(x); n++; } }
          if (n) out.push({ index: r.index, ms: r.ms, sigma: s / n, rmse: r.model.rmse! });
        }
        setState({ done: out.length, total: rows.length, rows: [...out] });
      }
    })();
    return () => { live = false; };
  }, [ctx.source, ctx.run.run_id, ctx.rows, enabled]);
  return state;
}

export function Calibration({ ctx }: { ctx: ResearchCtx }) {
  const hasVar = !!ctx.manifest.has_variance;
  const bins = ctx.validation.state === "ready" ? ctx.validation.value.reliability ?? [] : [];
  const cal = calibration(bins);
  const [perFrame, setPerFrame] = useState(ctx.demo);
  const fs = useFrameSigma(ctx, hasVar && perFrame && ctx.rows.length > 0);
  const σName = ctx.demo ? "Demo stand-in σ" : "Predicted σ";

  const head = (
    <SectionHead n="04" title="Confidence and calibration" lede={<>A model with a variance head states how wrong it expects to be, pixel by pixel (σ, in kelvin). Calibration asks whether that claim holds: pixels the model calls ±1 K should be off by about 1 K. The reliability diagram answers it against held-out truth.</>} />
  );

  if (ctx.validation.state === "loading") return <>{head}<Skeleton h={360} /></>;
  if (!hasVar || bins.length === 0) {
    return (
      <>
        {head}
        <div className="unavail-grid">
          <Unavailable id="unavailable-calibration" title="No uncertainty to calibrate for this run"
            why={!hasVar
              ? `${ctx.run.run_id} was produced without the variance head, so the model made no claim about its own error. A reliability diagram needs that claim; drawing one from anything else would be fabricated confidence.`
              : "The run has a variance field, but its validation carries no reliability bins (no held-out truth to score σ against)."}
            needs={[
              <>A model trained with the <b>variance head</b> (manifest <span className="mono">has_variance: true</span>).</>,
              <>A <b>holdout</b> run, so the validation file can bin predicted σ against the error actually observed.</>,
              <>Then <span className="mono">validation.json</span> carries <span className="mono">reliability: [{"{"}predicted, observed, n{"}"}]</span>.</>,
            ]}>
            {ctx.demo && <p className="fine">In the demo, <span className="mono">demo-season</span> carries a labelled stand-in σ so this view can be reviewed.</p>}
          </Unavailable>
          <div className="ghost" aria-hidden="true">
            <svg viewBox="0 0 240 240"><path d="M30 210H220M30 210V20" /><path className="g-diag" d="M30 210L220 20" /><text x="125" y="232">predicted σ (K)</text><text x="12" y="120" transform="rotate(-90 12 120)">observed RMS error (K)</text></svg>
            <span>How the diagram reads: points on the diagonal are calibrated. Axes only, no data.</span>
          </div>
        </div>
      </>
    );
  }

  const pts = bins.map((b) => ({ x: b.predicted, y: b.observed, n: b.n }));
  const frameMean = fs ? summarise(fs.rows.map((r) => r.sigma)) : null;
  return (
    <>
      {head}
      {ctx.demo && (
        <p className="banner-note" data-testid="demo-sigma-note">
          <b>Demo stand-in σ.</b> Derived from the disagreement between the two demo predictors (σ = 0.6 K + 0.45·|cross-fade − hold-last|). It is not any model's uncertainty. The calibration maths below is real; the claim it tests is a heuristic.
        </p>
      )}
      <div className="cal-layout">
        <Figure id="fig-reliability" title="Reliability diagram"
          caption={<>Pixels grouped into {bins.length} equal-count bins by predicted σ. Observed error is the RMS error of each bin, which equals σ for a calibrated Gaussian. Mean |error| would sit below the diagonal even for a perfect model.</>}
          source={ctx.demo ? "Source: demo validation (stand-in σ, every 7th pixel)." : "Source: /api/runs/{id}/validation · reliability."}
          table={<table className="dt"><thead><tr><th className="r">Predicted σ (K)</th><th className="r">Observed RMS (K)</th><th className="r">Ratio</th><th className="r">Pixels</th></tr></thead><tbody>{bins.map((b, i) => <tr key={i}><td className="r mono">{b.predicted.toFixed(2)}</td><td className="r mono">{b.observed.toFixed(2)}</td><td className="r mono">{(b.observed / b.predicted).toFixed(2)}</td><td className="r mono">{b.n.toLocaleString()}</td></tr>)}</tbody></table>}>
          <ReliabilityChart label="Reliability diagram: predicted sigma against observed RMS error" role="model" points={pts}
            xTitle={`${σName} (K)`} yTitle="Observed RMS error (K)" height={500}
            tip={(i) => (<>
              <div className="tip-h">Bin {i + 1} of {bins.length}</div>
              <TipRow label="Predicted σ" value={`${bins[i].predicted.toFixed(2)} K`} />
              <TipRow label="Observed RMS error" value={`${bins[i].observed.toFixed(2)} K`} strong />
              <TipRow label="Pixels" value={bins[i].n.toLocaleString()} />
              <div className="tip-foot">{bins[i].observed > bins[i].predicted ? "Errors larger than claimed" : "Errors smaller than claimed"} (×{(bins[i].observed / bins[i].predicted).toFixed(2)})</div>
            </>)} />
        </Figure>
        <aside className="cal-read" data-testid="calibration-reading">
          <span className="stat-l">Reading</span>
          <b className={`reading r-${cal!.reading.replace(/ /g, "-")}`}>{cal!.reading[0].toUpperCase() + cal!.reading.slice(1)}</b>
          <dl className="kvs">
            <div><dt>Observed ÷ predicted</dt><dd className="num"><Num value={cal!.ratio} digits={2} /><small>×</small></dd></div>
            <div><dt>Mean |gap| to diagonal</dt><dd className="num"><Num value={cal!.meanGap} digits={2} /><small>K</small></dd></div>
            <div><dt>Pixels scored</dt><dd className="mono">{cal!.n.toLocaleString()}</dd></div>
          </dl>
          <p className="fine">
            {cal!.reading === "over-confident" ? "Errors are larger than the model claims: treat its σ as a floor, not a range." : cal!.reading === "under-confident" ? "Errors are smaller than claimed: σ is conservative." : "σ tracks the observed error within ±15% on average."}
            {" "}Thresholds (ratio above 1.15 or below 0.87) are a display convention, not a test.
          </p>
        </aside>
      </div>

      <div className="cal-layout">
      <Figure id="fig-frame-sigma" title="Per-frame: mean σ against frame RMSE"
        caption="Does a frame the model is less sure about actually go worse? Each point is one held-out frame. Click a point to open that frame's σ view in the Console."
        source={ctx.demo ? "Source: demo variance field per frame (computed in browser)." : "Source: /field/variance per frame, /validation rmse."}
        actions={!perFrame && <button className="btn-sec sm" onClick={() => setPerFrame(true)}>Load {ctx.rows.length} variance fields</button>}
        table={fs && fs.rows.length > 0 ? <table className="dt"><thead><tr><th>Frame</th><th>Time</th><th className="r">Mean σ (K)</th><th className="r">RMSE (K)</th></tr></thead><tbody>{fs.rows.map((r) => <tr key={r.index}><td className="mono">{r.index}</td><td className="mono">{utcLabel(r.ms)}</td><td className="r mono">{r.sigma.toFixed(2)}</td><td className="r mono">{r.rmse.toFixed(2)}</td></tr>)}</tbody></table> : undefined}>
        {!perFrame ? (
          <p className="fine pad">Not loaded: this downloads one variance field per held-out frame{ctx.demo ? "" : " (several MB each on a full grid)"}.</p>
        ) : !fs || fs.rows.length < Math.min(3, fs.total) ? (
          <div className="progress-line"><span>Reading variance fields… {fs?.done ?? 0}/{fs?.total ?? ctx.rows.length}</span><i style={{ transform: `scaleX(${fs && fs.total ? fs.done / fs.total : 0})` }} /></div>
        ) : (
          <>
            <ReliabilityChart label="Per-frame mean sigma against RMSE" role="model" connect={false} showCounts={false} zones={false} height={440}
              points={fs.rows.map((r) => ({ x: r.sigma, y: r.rmse, n: 1, key: r.index }))}
              xTitle={`Mean ${σName} (K)`} yTitle="Frame RMSE (K)"
              onSelect={(i) => ctx.select(fs.rows[i].index)}
              tip={(i) => (<>
                <div className="tip-h">{utcLabel(fs.rows[i].ms, true)} · frame {fs.rows[i].index}</div>
                <TipRow role="model" label="Mean σ" value={`${fs.rows[i].sigma.toFixed(2)} K`} />
                <TipRow label="RMSE vs truth" value={`${fs.rows[i].rmse.toFixed(2)} K`} strong />
                <div className="tip-foot">Click to select</div>
              </>)} />
            <p className="fine">Mean σ across frames {frameMean?.mean?.toFixed(2)} K (range {frameMean?.min?.toFixed(2)}–{frameMean?.max?.toFixed(2)} K). {fs.done < fs.total ? `Loading ${fs.done}/${fs.total}…` : ""}</p>
          </>
        )}
      </Figure>
        <aside className="cal-read interp" data-testid="calibration-interpretation">
          <span className="stat-l">How to use σ</span>
          <ul>
            <li><b>Above the diagonal</b> the model is over-confident: its errors are bigger than it says. Widen any range built from σ by the ratio on the left.</li>
            <li><b>Below the diagonal</b> it is under-confident: the claim is safe but loose.</li>
            <li><b>Per frame</b>, a useful σ rises with the frame's error. A flat cloud of points means σ ranks pixels within a frame but not frames against each other.</li>
            <li>σ describes this run's held-out frames only. Calibration can change with season, sensor and cloud regime.</li>
          </ul>
        </aside>
      </div>
      {ctx.selected !== null && <div className="sel-bar"><span><Swatch role="model" />Selected frame <b className="mono">{ctx.selected}</b></span><ConsoleLink run={ctx.run.run_id} index={ctx.selected} mode="sigma">View its σ map in the Console</ConsoleLink></div>}
    </>
  );
}
