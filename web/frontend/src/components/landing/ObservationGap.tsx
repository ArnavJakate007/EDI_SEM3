import { useEffect, useRef, useState } from "react";
import gapA from "../../assets/landing/recon-t0.jpg";
import gapB from "../../assets/landing/recon-t2.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { OBSERVATION_GAP, OBSERVATION_GAP_FRAMES, OBSERVATION_GAP_LABEL } from "./content";

// Data imagery, not photography: these two frames keep their own values and are
// never toned, so a reader can trust what the pixels say. They descend the page
// the way the time runs: A high on the left, B low on the right, and between them
// a ruler of the ten minutes nobody saw, one tick a minute. The one motion is a
// scan line passing over each frame, north to south the way a geostationary
// imager sweeps, A first and B after a beat; it never hides a pixel.
const MINUTES = Array.from({ length: 11 }, (_, i) => i);

export function ObservationGap() {
  const timelineRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    const el = timelineRef.current;
    if (!el || reducedMotion || scanned || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setScanned(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reducedMotion, scanned]);

  return (
    <section className="observation-gap">
      <div className="container">
        <h2 className="observation-gap__headline">{OBSERVATION_GAP.headline}</h2>

        <div
          ref={timelineRef}
          className="observation-gap__timeline"
          data-scan={scanned && !reducedMotion ? "run" : undefined}
        >
          <figure className="observation-gap__frame observation-gap__frame--a">
            <div className="observation-gap__image">
              <img src={gapA} alt="Real GOES-19 observation, start of the gap" width={720} height={560} />
              <span className="observation-gap__scan" aria-hidden="true" />
            </div>
            <figcaption>
              <span className="observation-gap__tag">Observation A</span>
              <time className="num">{OBSERVATION_GAP_FRAMES.a.timestamp}</time>
            </figcaption>
          </figure>

          <p className="lead muted observation-gap__lead">{OBSERVATION_GAP.body}</p>

          <div className="observation-gap__ruler" aria-hidden="true">
            <span className="observation-gap__ruler-label">{OBSERVATION_GAP_LABEL}</span>
            <span className="observation-gap__ticks">
              {MINUTES.map((m) => (
                <i key={m} data-end={m === 0 || m === MINUTES.length - 1 ? "" : undefined} />
              ))}
            </span>
          </div>

          <figure className="observation-gap__frame observation-gap__frame--b">
            <div className="observation-gap__image">
              <img src={gapB} alt="Real GOES-19 observation, end of the gap" width={720} height={560} />
              <span className="observation-gap__scan" aria-hidden="true" />
            </div>
            <figcaption>
              <span className="observation-gap__tag">Observation B</span>
              <time className="num">{OBSERVATION_GAP_FRAMES.b.timestamp}</time>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
