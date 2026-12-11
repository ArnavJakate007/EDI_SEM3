import { AppLink, Arrow } from "./shared";

type Cap = {
  n: string; name: string; what: string;
  needs: string; scope: "every" | "holdout" | "sigma" | "frames";
  to: { view: "console" | "research"; extra: Record<string, string>; label: string };
};

const CAPS: Cap[] = [
  { n: "01", name: "Temporal super-resolution", what: "Synthesise frames between consecutive observations, doubling the effective cadence: 30 minutes becomes 15.", needs: "Every run", scope: "every", to: { view: "console", extra: { mode: "observe" }, label: "Console · Observe" } },
  { n: "02", name: "Intermediate-frame reconstruction", what: "Scrub the timeline and inspect each reconstructed frame next to the two observations it was built from, with its provenance stated.", needs: "Every run", scope: "every", to: { view: "console", extra: { mode: "observe" }, label: "Console · Observe" } },
  { n: "03", name: "Model against baseline", what: "Compare the model with Farnebäck flow frame by frame and metric by metric, with the right direction applied to each. No overall winner is declared.", needs: "Holdout runs", scope: "holdout", to: { view: "research", extra: { s: "compare" }, label: "Research · Head-to-head" } },
  { n: "04", name: "Error analysis", what: "See where and when the prediction misses: per-frame trends, a spatial error map, hotspots, and the frames most worth opening.", needs: "Holdout runs", scope: "holdout", to: { view: "research", extra: { s: "errors" }, label: "Research · Error analysis" } },
  { n: "05", name: "Uncertainty analysis", what: "A per-pixel σ in kelvin, and a reliability diagram that asks whether that confidence is honest.", needs: "A variance head, on a holdout run", scope: "sigma", to: { view: "research", extra: { s: "calibration" }, label: "Research · Calibration" } },
  { n: "06", name: "Motion analysis", what: "Image motion between frames, scored against NOAA's operational winds when a granule is available. It is image motion, not a validated wind.", needs: "Synthetic frames", scope: "frames", to: { view: "research", extra: { s: "motion" }, label: "Research · Motion" } },
  { n: "07", name: "Evaluation against held-out observations", what: "Compare each reconstructed frame with the real observation that was withheld at that time: MAE in kelvin first, then RMSE, PSNR and SSIM.", needs: "Holdout runs", scope: "holdout", to: { view: "research", extra: { s: "metrics" }, label: "Research · Performance" } },
];

const SCOPE_NOTE: Record<Cap["scope"], string> = {
  every: "Needs only the observations.",
  holdout: "Needs held-out observations kept as truth.",
  sigma: "Needs a model trained with the variance head.",
  frames: "Needs synthetic frames to compare.",
};

export function Capabilities() {
  return (
    <section id="capabilities" className="caps-sec" data-testid="capabilities" aria-labelledby="cap-h">
      <div className="wrap">
        <header className="sec-head">
          <span className="eyebrow-l rv"><b className="mono">03</b>Scientific capabilities</span>
          <h2 id="cap-h" className="rv" style={{ ["--d" as string]: "60ms" }}>What a run can show you.</h2>
          <p className="lede rv" style={{ ["--d" as string]: "120ms" }}>Not every capability exists for every run. Each one below says what it needs, and the application says so too when a run cannot provide it.</p>
        </header>
        <ul className="caplist">
          {CAPS.map((c, i) => (
            <li key={c.n} className="cap-row rv" style={{ ["--d" as string]: `${(i % 2) * 80}ms` }} data-scope={c.scope} data-testid="capability">
              <span className="cap-n mono">{c.n}</span>
              <div className="cap-main">
                <h3>{c.name}</h3>
                <p>{c.what}</p>
              </div>
              <div className="cap-need">
                <span className={`need need-${c.scope}`}>{c.needs}</span>
                <span className="need-note">{SCOPE_NOTE[c.scope]}</span>
              </div>
              <AppLink view={c.to.view} extra={c.to.extra} className="cap-go">{c.to.label}<Arrow /></AppLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
