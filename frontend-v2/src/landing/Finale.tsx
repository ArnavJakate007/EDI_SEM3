import { AppLink, Arrow } from "./shared";

export function Finale() {
  return (
    <section id="start" className="finale" data-testid="finale" aria-labelledby="fin-h">
      <div className="wrap finale-in">
        <span className="eyebrow-l rv"><b className="mono">05</b>Begin</span>
        <h2 id="fin-h" className="rv" style={{ ["--d" as string]: "60ms" }}>See the frames the satellite never took.</h2>
        <p className="lede rv" style={{ ["--d" as string]: "120ms" }}>Scrub a run frame by frame in the Console, or open the Research dashboard to see where the model earns its keep and where it does not. Both run on a clearly labelled demo scene until a backend is connected.</p>
        <div className="l-actions rv" style={{ ["--d" as string]: "180ms" }}>
          <AppLink view="console" className="btn-pri xl" testId="cta-console">Open Console<Arrow /></AppLink>
          <AppLink view="research" className="btn-sec xl" testId="cta-research">Explore research</AppLink>
        </div>
      </div>
      <footer className="lfoot">
        <div className="wrap lfoot-in">
          <div className="lfoot-brand"><b>Sat<i>TSR</i></b><span>Cross-sensor temporal super-resolution for geostationary thermal imagery.</span></div>
          <ul className="credits">
            <li>Earth surface: NASA <i>Blue Marble: Next Generation</i>, Reto Stöckli, NASA Earth Observatory (public domain).</li>
            <li>The cloud layer in the 3D view is procedural and decorative, not an observation.</li>
            <li>Frames and arrows in the diagrams come from a generated demo scene, not satellite data.</li>
            <li>Evidence figures are quoted from the project's result files; nothing on this page is computed from demo data.</li>
          </ul>
        </div>
      </footer>
    </section>
  );
}
