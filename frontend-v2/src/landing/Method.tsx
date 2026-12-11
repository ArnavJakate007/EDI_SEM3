import { forwardRef } from "react";
import { cssGradient } from "../domain/colormap";
import type { DemoFrames } from "./frames";
import { DemoNote, FrameCanvas, ProvTag, useDemoFrames } from "./shared";

function Flow({ f }: { f: DemoFrames | null }) {
  return (
    <div className="flowbox">
      <FrameCanvas src={f?.t0} prov="neutral" label="Observation at T0 with motion vectors drawn over it (demo scene)" />
      <svg viewBox="0 0 288 224" aria-hidden="true" preserveAspectRatio="none">
        <defs><marker id="fa" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L8 4L0 8z" fill="#fff" /></marker></defs>
        {f?.flow.filter((_, i) => i % 2 === 0).map((v, i) => (v.dx || v.dy) && <line key={i} x1={v.x} y1={v.y} x2={v.x + v.dx * 1.35} y2={v.y + v.dy * 1.35} stroke="#fff" strokeWidth="1.3" strokeLinecap="round" markerEnd="url(#fa)" opacity=".92" />)}
      </svg>
    </div>
  );
}

type Step = { n: string; title: string; body: string; term: string; visual: (f: DemoFrames | null) => React.ReactNode; note: string };

const STEPS: Step[] = [
  {
    n: "01", title: "Take two real observations", term: "Input",
    body: "Two brightness-temperature frames, I₀ and I₂, from a geostationary imager. Temperatures from 180 K to 330 K are scaled to the range 0 to 1.",
    visual: (f) => (
      <div className="pair">
        <figure><FrameCanvas src={f?.t0} prov="observed" label="First observation, I₀ (demo scene)" /><figcaption><ProvTag prov="observed">I₀</ProvTag></figcaption></figure>
        <figure><FrameCanvas src={f?.t1} prov="observed" label="Second observation, I₂ (demo scene)" /><figcaption><ProvTag prov="observed">I₂</ProvTag></figcaption></figure>
        <div className="cbar-h" aria-hidden="true"><i style={{ background: cssGradient("ir", "to right") }} /><span className="mono">180 K</span><span className="mono">330 K → [0, 1]</span></div>
      </div>
    ),
    note: "Cold cloud tops are bright and warm surface is dark in the thermal-infrared colour scale used throughout.",
  },
  {
    n: "02", title: "Measure how the scene moved", term: "Temporal information",
    body: "Classical dense optical flow (Farnebäck) estimates the motion between the two frames. It is not a learned flow network. Replacing one with the other removed about 430 thousand parameters and improved accuracy, which the project records as its main architectural finding.",
    visual: (f) => <Flow f={f} />,
    note: "Arrows: a simple block-matching stand-in on demo imagery, drawn to show the idea. Not the project's Farnebäck output.",
  },
  {
    n: "03", title: "Estimate the frame in between", term: "IFNet",
    body: "A RIFE-style coarse-to-fine fusion, at scales 4, 2 and 1, combines the motion-warped inputs into an estimate of the middle frame.",
    visual: (f) => (
      <div className="scales">
        <figure><FrameCanvas src={f?.scale4} prov="neutral" pixelated label="Coarse estimate, scale 4" /><figcaption className="mono">scale 4</figcaption></figure>
        <figure><FrameCanvas src={f?.scale2} prov="neutral" pixelated label="Medium estimate, scale 2" /><figcaption className="mono">scale 2</figcaption></figure>
        <figure><FrameCanvas src={f?.recon} prov="neutral" label="Full-resolution estimate, scale 1" /><figcaption className="mono">scale 1</figcaption></figure>
      </div>
    ),
    note: "An illustration of coarse-to-fine refinement using a demo frame. Not the network's internal activations.",
  },
  {
    n: "04", title: "Refine, and flag it synthetic", term: "RefineNet · VarianceHead",
    body: "A small U-Net applies a bounded residual correction. An optional VarianceHead adds a per-pixel uncertainty σ in kelvin. About 1.1 million parameters in all. The output is written with synthetic = 1 in the NetCDF, so it can never be mistaken for an observation.",
    visual: (f) => (
      <div className="single">
        <FrameCanvas src={f?.recon} prov="synthetic" label="Reconstructed frame, flagged synthetic (demo stand-in)" />
        <div className="chips"><ProvTag prov="synthetic">synthetic = 1</ProvTag><span className="chip-plain"><b className="mono">σ</b> per pixel, in K · optional</span></div>
      </div>
    ),
    note: "The frame shown is the demo's naive stand-in, not a SatTSR reconstruction.",
  },
  {
    n: "05", title: "Score it against what was withheld", term: "Evaluation",
    body: "When the real observation at that time was held out, the reconstructed frame is compared with it: mean absolute error in kelvin first, then RMSE, PSNR and SSIM. A held-out frame is evidence; an unscored one is only a picture.",
    visual: (f) => (
      <div className="trio">
        <figure><FrameCanvas src={f?.truth} prov="truth" label="Held-out truth (demo scene)" /><figcaption><ProvTag prov="truth">Held-out truth</ProvTag></figcaption></figure>
        <figure><FrameCanvas src={f?.recon} prov="synthetic" label="Reconstructed frame (demo stand-in)" /><figcaption><ProvTag prov="synthetic">Reconstructed</ProvTag></figcaption></figure>
        <figure><FrameCanvas src={f?.error} prov="error" label="Absolute error between them" /><figcaption><span className="chip-plain">|error|, 0 to 10 K</span></figcaption></figure>
      </div>
    ),
    note: "Demo imagery. No error value is quoted here, because none of this is SatTSR performance.",
  },
];

export const Method = forwardRef<HTMLElement>(function Method(_, ref) {
  const f = useDemoFrames();
  return (
    <section id="method" className="method" ref={ref} data-testid="method" aria-labelledby="method-h">
      <div className="wrap method-grid">
        <header className="method-head">
          <span className="eyebrow-l rv"><b className="mono">02</b>How SatTSR works</span>
          <h2 id="method-h" className="rv" style={{ ["--d" as string]: "60ms" }}>Two real frames in. One flagged synthetic frame out.</h2>
          <p className="lede rv" style={{ ["--d" as string]: "120ms" }}>The pipeline is deliberately plain: classical motion estimation, a compact fusion network, a bounded correction, and a score against the truth wherever the truth exists.</p>
          <DemoNote>Images in this section are generated, for illustration.</DemoNote>
          <ol className="m-index" aria-label="Pipeline steps">
            {STEPS.map((s, i) => (
              <li key={s.n} style={{ ["--i" as string]: i }}><span className="mono">{s.n}</span>{s.term}</li>
            ))}
            <i className="m-rail" aria-hidden="true"><i className="m-rail-fill" /></i>
          </ol>
        </header>
        <ol className="steps">
          {STEPS.map((s) => (
            <li key={s.n} className="step rv" data-testid="step">
              <div className="step-n mono">{s.n}</div>
              <div className="step-body">
                <span className="step-term">{s.term}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
              <div className="step-vis">
                {s.visual(f)}
                <p className="step-note">{s.note}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
});
