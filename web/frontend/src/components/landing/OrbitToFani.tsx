import { useLayoutEffect, useRef } from "react";
import faniA from "../../assets/landing/fani/observed-0415.jpg";
import faniB from "../../assets/landing/fani/reconstructed-0445.jpg";
import faniC from "../../assets/landing/fani/observed-0515.jpg";
import { ORBIT_CREDIT, ORBIT_FRAMES, ORBIT_HEADLINE, ORBIT_STEPS } from "./content";
import { savesData } from "./earthMap";
import { OrbitTrack } from "./OrbitTrack";

const IMAGES: Record<string, string> = { a: faniA, b: faniB, c: faniC };

/** Where the stage is pinned and driven: motion allowed, two columns, and a screen
 *  tall enough for all the text, which narrower columns wrap into more lines. */
const LIVE = [
  "(min-width: 60.0625rem) and (min-height: 45rem) and (prefers-reduced-motion: no-preference)",
  "(min-width: 75rem) and (min-height: 38rem) and (prefers-reduced-motion: no-preference)",
].join(", ");

/**
 * From the hero's Earth down to one storm. As rendered it is a still page: three
 * INSAT-3DR frames side by side, the track on the last, four facts beneath. On a
 * wide screen with motion allowed, `orbitScroll` pins the same markup and lets the
 * scroll play it, so the two never say different things.
 */
export function OrbitToFani() {
  const sectionRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof window.matchMedia !== "function" || savesData()) return;
    const query = window.matchMedia(LIVE);
    let unmount: (() => void) | null = null;
    let run = 0;

    const stop = () => {
      run++;
      unmount?.();
      unmount = null;
      delete section.dataset.live;
    };
    const sync = () => {
      stop();
      if (!query.matches || typeof IntersectionObserver !== "function") return;
      // Set before the first paint: it reserves the pinned length, so nothing below
      // moves when the script arrives.
      section.dataset.live = "";
      const mine = run;
      import("./orbitScroll")
        .then(({ mountOrbit }) => { if (mine === run) unmount = mountOrbit(section, faniA, stop); })
        .catch(() => { if (mine === run) stop(); });
    };

    sync();
    query.addEventListener("change", sync);
    return () => { query.removeEventListener("change", sync); stop(); };
  }, []);

  return (
    <section className="orbit" ref={sectionRef} aria-labelledby="orbit-title">
      <div className="orbit__stage">
        <div className="orbit__sky" aria-hidden="true"><canvas className="orbit__globe" /></div>
        <div className="container orbit__grid">
          <h2 className="orbit__headline" id="orbit-title">{ORBIT_HEADLINE}</h2>

          <ol className="orbit__frames">
            {ORBIT_FRAMES.map((frame) => (
              <li key={frame.key} data-frame={frame.key} className={`orbit__frame${frame.synthetic ? " orbit__frame--synthetic" : ""}`}>
                <figure>
                  <div className="orbit__picture">
                    <img src={IMAGES[frame.key]} alt={frame.alt} width={360} height={320} decoding="async" fetchPriority="low" />
                    {frame.key === "c" && <OrbitTrack />}
                  </div>
                  <figcaption><span>{frame.label}</span> <time dateTime={frame.dateTime}>{frame.time}</time></figcaption>
                </figure>
              </li>
            ))}
          </ol>

          <ol className="orbit__steps">
            {ORBIT_STEPS.map((step) => (
              <li key={step.id} className="orbit__step">
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>

          <div className="orbit__foot">
            <p className="orbit__readout" aria-hidden="true" />
            <p className="orbit__credit">{ORBIT_CREDIT}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
