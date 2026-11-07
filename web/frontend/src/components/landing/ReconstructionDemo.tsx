import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import reconT0 from "../../assets/landing/recon-t0.jpg";
import reconT1 from "../../assets/landing/recon-t1.jpg";
import reconT2 from "../../assets/landing/recon-t2.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { api } from "../../lib/api";
import { HOLDOUT_COMPARE, RECONSTRUCTION_DEMO, THERMAL_LEGEND } from "./content";

const IMAGES = [reconT0, reconT1, reconT2];
const T_LABELS = ["0", "½", "1"];
const PLAYBACK_MS = 900;

/** A real sattsr-vs-truth reveal slider, not a mockup: both images are the
 * same live API the dashboard uses, for the same held-out frame the
 * Evidence section's uncertainty heatmap shows. Degrades to an honest
 * message rather than a broken image if the backend isn't reachable. */
function HoldoutCompare() {
  const [split, setSplit] = useState(50);
  const [failed, setFailed] = useState(false);
  const modelUrl = api.frameUrl(HOLDOUT_COMPARE.runId, HOLDOUT_COMPARE.frameIndex);
  const truthUrl = api.referenceUrl(HOLDOUT_COMPARE.runId, HOLDOUT_COMPARE.frameIndex, "truth");

  if (failed) {
    return (
      <div className="reconstruction-demo__compare">
        <p className="label">{HOLDOUT_COMPARE.eyebrow}</p>
        <p className="muted small">
          Live comparison unavailable (backend unreachable) — the scrubber above is still real.
        </p>
      </div>
    );
  }

  return (
    <div className="reconstruction-demo__compare">
      <p className="label">{HOLDOUT_COMPARE.eyebrow}</p>
      <div className="reconstruction-demo__compare-frame">
        <img src={truthUrl} alt={`Held-out ground truth observation, ${HOLDOUT_COMPARE.timestamp}`} onError={() => setFailed(true)} />
        <div className="reconstruction-demo__compare-clip" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}>
          <img src={modelUrl} alt={`sattsr's reconstruction for the same timestamp, ${HOLDOUT_COMPARE.timestamp}`} onError={() => setFailed(true)} />
        </div>
        <div className="reconstruction-demo__compare-line" style={{ left: `${split}%` }} aria-hidden="true" />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        onChange={(e) => setSplit(Number(e.target.value))}
        aria-label={`Reveal slider: ${HOLDOUT_COMPARE.modelLabel} vs ${HOLDOUT_COMPARE.truthLabel}`}
      />
      <div className="reconstruction-demo__compare-labels mono small">
        <span>{HOLDOUT_COMPARE.modelLabel}</span>
        <span>{HOLDOUT_COMPARE.truthLabel}</span>
      </div>
      <p className="muted small">{HOLDOUT_COMPARE.note}</p>
    </div>
  );
}

export function ReconstructionDemo() {
  const reducedMotion = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frame = RECONSTRUCTION_DEMO.frames[index];

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % IMAGES.length), PLAYBACK_MS);
    return () => window.clearInterval(id);
  }, [playing]);

  return (
    <motion.section
      id="reconstruction"
      className="reconstruction-demo"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
    >
      <p className="label">{RECONSTRUCTION_DEMO.eyebrow}</p>
      <h2>{RECONSTRUCTION_DEMO.headline}</h2>
      <p className="reconstruction-demo__body">{RECONSTRUCTION_DEMO.body}</p>

      <div className="reconstruction-demo__viewer">
        <img src={IMAGES[index]} alt={`sattsr reconstruction frame, ${frame.timestamp}`} />
        <span className="reconstruction-demo__badge" data-kind={frame.classification.toLowerCase()}>
          {frame.classification}
        </span>
        <span className="reconstruction-demo__timestamp mono">{frame.timestamp}</span>
        <div className="reconstruction-demo__legend">
          <span className="reconstruction-demo__legend-label">{THERMAL_LEGEND.label}</span>
          <span className="mono">{THERMAL_LEGEND.min}</span>
          <span className="reconstruction-demo__legend-bar" aria-hidden="true" />
          <span className="mono">{THERMAL_LEGEND.max}</span>
        </div>
      </div>

      <div className="reconstruction-demo__controls">
        <button type="button" className="reconstruction-demo__play" onClick={() => setPlaying((p) => !p)}>
          {playing ? "Pause" : "Play"}
        </button>
        <input
          type="range"
          min={0}
          max={IMAGES.length - 1}
          step={1}
          value={index}
          onChange={(e) => {
            setPlaying(false);
            setIndex(Number(e.target.value));
          }}
          aria-label="Frame timeline"
        />
        <span className="mono small">T = {T_LABELS[index]}</span>
      </div>

      <p className="reconstruction-demo__sensor small muted">Sensor: {RECONSTRUCTION_DEMO.sensor}</p>

      <HoldoutCompare />
    </motion.section>
  );
}
