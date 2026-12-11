import { forwardRef } from "react";
import { DemoNote, FrameCanvas, ProvTag, useDemoFrames } from "./shared";

const CAPTIONS = [
  { h: "An observation at T0.", p: "The imager completes a scan. For a moment, the atmosphere is on record." },
  { h: "Then nothing, for the length of a scan interval.", p: "Cloud systems keep growing, drifting and decaying. The record cannot say how, because the imager has already moved on." },
  { h: "The next scan lands at T1.", p: "Two real observations, thirty minutes apart. What happened between them is the gap." },
  { h: "SatTSR fills it, and says so.", p: "A frame is synthesised from the two observations that bracket it, at the midpoint in time. It is flagged synthetic, never passed off as an observation." },
] as const;

const CADENCES = [
  { name: "GOES-19 mesoscale", min: "1 min" },
  { name: "GOES-19 full disk", min: "10 min" },
  { name: "INSAT-3DR/3DS", min: "30 min" },
];

/** Sticky, scroll-scrubbed timeline. The page sets --p (0..1) and data-phase on this element. */
export const Gap = forwardRef<HTMLElement>(function Gap(_, ref) {
  const f = useDemoFrames();
  return (
    <section id="gap" className="gap" ref={ref} data-phase="0" data-testid="gap" aria-labelledby="gap-h">
      <div className="gap-stage">
        <div className="gap-bg" aria-hidden="true"><i className="gap-glow" /><i className="gap-scan" /></div>
        <div className="wrap gap-grid">
          <div className="gap-copy">
            <span className="eyebrow-l"><b className="mono">01</b>The observation gap</span>
            <h2 id="gap-h">Fifteen minutes nobody recorded.</h2>
            <div className="caps" aria-live="polite">
              {CAPTIONS.map((c, i) => (
                <div className="cap" data-i={i} key={i}>
                  <h3>{c.h}</h3>
                  <p>{c.p}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="gap-vis" role="group" aria-label="Timeline: observation at T0, an unobserved interval, observation at T1, then a reconstructed frame between them">
            <div className="tline">
              <div className="slot slot-a">
                <FrameCanvas src={f?.t0} prov="observed" label="Observed frame at T0 (demo scene)" />
                <ProvTag prov="observed">Observed</ProvTag>
                <span className="mono slot-t">T0</span>
              </div>
              <div className="slot slot-m">
                <div className="void" aria-hidden="true"><span>no observation</span></div>
                <FrameCanvas src={f?.recon} prov="synthetic" className="recon" label="Reconstructed frame between T0 and T1 (demo stand-in, flagged synthetic)" />
                <ProvTag prov="synthetic">Synthetic</ProvTag>
                <span className="mono slot-t">T0 + 15 min</span>
              </div>
              <div className="slot slot-b">
                <FrameCanvas src={f?.t1} prov="observed" label="Observed frame at T1 (demo scene)" />
                <ProvTag prov="observed">Observed</ProvTag>
                <span className="mono slot-t">T1 = T0 + 30 min</span>
              </div>
            </div>

            <div className="g-axis" aria-hidden="true">
              <i className="g-axis-line" /><i className="g-axis-fill" />
              <i className="tick t0" /><i className="tick tm" /><i className="tick t1" />
              <i className="clock" />
              <span className="gap-brace">30 min between scans</span>
              <span className="gap-brace gap-brace-2">15 min effective cadence</span>
            </div>

            <div className="cad">
              <span className="cad-h">Cadences in this project</span>
              {CADENCES.map((c) => <span key={c.name}><b className="mono">{c.min}</b>{c.name}</span>)}
            </div>
            <DemoNote>The middle frame is the demo's simple stand-in interpolation, not SatTSR output.</DemoNote>
          </div>
        </div>
      </div>
    </section>
  );
});
