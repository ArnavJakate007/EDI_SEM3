import { motion } from "framer-motion";
import gapA from "../../assets/landing/recon-t0.jpg";
import gapB from "../../assets/landing/recon-t2.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { OBSERVATION_GAP, OBSERVATION_GAP_LABEL, RECONSTRUCTION_DEMO } from "./content";

// The same real pair the reconstruction demo scrubs through -- frames[0] and
// frames[2], both Observed. The synthetic frame between them is deliberately
// withheld here; resolving the gap is the next section's job.
const FRAME_A = RECONSTRUCTION_DEMO.frames[0];
const FRAME_B = RECONSTRUCTION_DEMO.frames[2];

export function ObservationGap() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <motion.section
      className="observation-gap"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
    >
      <p className="label">{OBSERVATION_GAP.eyebrow}</p>
      <h2>{OBSERVATION_GAP.headline}</h2>
      <p className="observation-gap__body muted">{OBSERVATION_GAP.body}</p>

      <div className="observation-gap__timeline">
        <figure className="observation-gap__frame">
          <img src={gapA} alt="Real GOES-19 observation, start of the gap" />
          <figcaption>
            <span className="observation-gap__tag">Observation A</span>
            <span className="mono small">{FRAME_A.timestamp}</span>
          </figcaption>
        </figure>

        <div className="observation-gap__divider" aria-hidden="true">
          <span className="observation-gap__divider-line" />
          <span className="observation-gap__divider-label mono">{OBSERVATION_GAP_LABEL}</span>
          <span className="observation-gap__divider-line" />
        </div>

        <figure className="observation-gap__frame">
          <img src={gapB} alt="Real GOES-19 observation, end of the gap" />
          <figcaption>
            <span className="observation-gap__tag">Observation B</span>
            <span className="mono small">{FRAME_B.timestamp}</span>
          </figcaption>
        </figure>
      </div>
    </motion.section>
  );
}
