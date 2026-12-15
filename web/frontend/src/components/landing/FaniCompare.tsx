import { useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import observed from "../../assets/landing/fani/observed-0445-full.webp";
import synthetic from "../../assets/landing/fani/synthetic-0445-full.webp";
import { SwipeDivider, SwipeLayer } from "../StageNotes";
import { FANI_COMPARE } from "./content";

/**
 * The dashboard's swipe comparison on one held-out frame: the model's 04:45 beside
 * the scan INSAT-3DR made at that minute. The range input is the control; dragging
 * on the picture moves the same value.
 */
export function FaniCompare() {
  const stageRef = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(50);

  const moveTo = (clientX: number) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box?.width) return;
    setSplit(Math.round(Math.min(1, Math.max(0, (clientX - box.left) / box.width)) * 100));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    moveTo(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) moveTo(event.clientX);
  };

  return (
    <section className="compare" aria-labelledby="compare-title">
      <div className="container">
        <h2 className="compare__headline" id="compare-title">{FANI_COMPARE.headline}</h2>

        <div className="compare__grid">
          <div className="compare__tool">
            <div className="compare__stage" ref={stageRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove}>
              <img src={synthetic} alt={FANI_COMPARE.alt} width={560} height={320} loading="lazy" decoding="async" draggable={false} />
              <SwipeLayer
                src={observed} kind="truth" split={split} lazy
                baseLabel={FANI_COMPARE.syntheticLabel} label={FANI_COMPARE.observedLabel}
              />
              <span className="compare__grip" style={{ left: `${split}%` }} aria-hidden="true" />
            </div>
            <SwipeDivider split={split} onSplit={setSplit} />
          </div>

          <div className="compare__result">
            <h3>{FANI_COMPARE.errorTitle}</h3>
            <dl className="compare__errors">
              {FANI_COMPARE.errors.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className="figure">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="muted">{FANI_COMPARE.note}</p>
            <Link className="button button--secondary" to={FANI_COMPARE.href}>{FANI_COMPARE.linkLabel}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
