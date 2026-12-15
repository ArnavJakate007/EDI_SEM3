import { useState } from "react";
import { BrutalButton, BrutalSelect } from "./brutal";
import { api } from "../lib/api";
import type { AdvantageMap } from "../lib/advantage";

/** Permanent caveat beside every view of predicted uncertainty. Not dismissible. */
export function UncertaintyCaveat() {
  return (
    <p className="caveat" role="note">
      <strong>Predicted σ is not a guarantee of error.</strong> Current calibration may understate
      error in deep convection (&lt; 235 K) and was measured on an earlier evaluation split;
      interpret with care.
    </p>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Legend for the advantage map: states, hatches, tolerance, shares, and what it is not. */
export function AdvantageLegend({ map }: { map: AdvantageMap | null }) {
  return (
    <div className="adv-legend" role="group" aria-label="Advantage map legend">
      <ul className="adv-legend__list">
        <li><span className="adv-swatch adv-swatch--model" aria-hidden="true" />
          Model lower error{map ? `, ${pct(map.shares.model)} of tiles` : ""}</li>
        <li><span className="adv-swatch adv-swatch--baseline" aria-hidden="true" />
          Farnebäck lower error{map ? `, ${pct(map.shares.baseline)}` : ""}</li>
        <li><span className="adv-swatch adv-swatch--equal" aria-hidden="true" />
          Approximately equal (within ±{map ? map.tau : 0.05} K){map ? `, ${pct(map.shares.equal)}` : ""}</li>
      </ul>
      <p className="small muted">
        {map ? `${map.tile}-px tiles, mean absolute error per tile. ${map.validTiles} of ${map.tiles.length} tiles have valid data. ` : ""}
        Stronger fill = larger margin. Single frame, descriptive; not a significance test.
        Pooled evidence is in the Metrics tab.
      </p>
    </div>
  );
}

type SwipeProps = {
  runId: string;
  index: number;
  /** What the left side (the canvas) is, for its label. */
  baseLabel: string;
};

/**
 * Swipe comparison: the canvas on the left, a held-out reference on the right of a
 * draggable divider. Only offered on frames with held-out truth. The divider is a
 * range input, so it is keyboard- and touch-operable with no pointer plumbing.
 */
export function useSwipeCompare() {
  const [kind, setKind] = useState<"truth" | "farneback" | null>(null);
  const [split, setSplit] = useState(50);
  return { kind, setKind, split, setSplit };
}

export function SwipeStage({ runId, index, kind, split, baseLabel }: SwipeProps & { kind: "truth" | "farneback"; split: number }) {
  return (
    <SwipeLayer
      src={api.referenceUrl(runId, index, kind)}
      kind={kind}
      split={split}
      baseLabel={baseLabel}
      label={kind === "truth" ? "TRUTH (HELD OUT)" : "FARNEBÄCK BASELINE"}
    />
  );
}

/** The comparison itself, over whatever it is laid on: the dashboard's canvas, or
 *  the landing page's still. The reference shows right of the divider. */
export function SwipeLayer({ src, kind, split, baseLabel, label, lazy }: {
  src: string; kind: "truth" | "farneback"; split: number; baseLabel: string; label: string; lazy?: boolean;
}) {
  return (
    <div className="swipe" aria-hidden="true">
      <img className="swipe__img" src={src} alt="" loading={lazy ? "lazy" : undefined} style={{ clipPath: `inset(0 0 0 ${split}%)` }} />
      <span className="swipe__line" style={{ left: `${split}%` }} />
      <span className="swipe__tag swipe__tag--left">{baseLabel}</span>
      <span className={`swipe__tag swipe__tag--right swipe__tag--${kind}`}>{label}</span>
    </div>
  );
}

/** The divider's control: a range input, so keyboard and touch work as they are. */
export function SwipeDivider({ split, onSplit }: { split: number; onSplit: (n: number) => void }) {
  return (
    <input
      className="brutal-range" type="range" min={0} max={100} step={1} value={split}
      aria-label="Swipe divider position"
      aria-valuetext={`${split}% of the frame`}
      onChange={(e) => onSplit(Number(e.target.value))}
      onKeyDown={(e) => e.stopPropagation()}
    />
  );
}

export function SwipeControls({
  kind, split, onKind, onSplit, available,
}: {
  kind: "truth" | "farneback" | null; split: number;
  onKind: (k: "truth" | "farneback" | null) => void; onSplit: (n: number) => void;
  available: boolean;
}) {
  return (
    <div className="swipe-controls">
      <label className="range-field">
        <span className="label">Compare</span>
        <BrutalSelect
          id="swipe-kind"
          value={kind ?? ""}
          disabled={!available}
          title={available ? undefined : "Swipe comparison needs a held-out frame with ground truth"}
          onChange={(e) => onKind((e.target.value || null) as "truth" | "farneback" | null)}
        >
          <option value="">Off</option>
          <option value="truth">Held-out truth</option>
          <option value="farneback">Farnebäck baseline</option>
        </BrutalSelect>
      </label>
      {kind && (
        <label className="range-field">
          <span className="label">Divider</span>
          <SwipeDivider split={split} onSplit={onSplit} />
          <BrutalButton size="sm" onClick={() => onKind(null)}>Close</BrutalButton>
        </label>
      )}
      {!available && <span className="small muted">No held-out truth for this frame.</span>}
    </div>
  );
}
