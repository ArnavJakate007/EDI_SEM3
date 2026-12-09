import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CloudBadge } from "./CloudBadge";
import { api, type FrameMetadata, type Manifest } from "../lib/api";
import {
  formatClock, formatTimestamp, indexAtFraction, keyToAction, sampleIndices, slotCenter,
  type PlayerAction,
} from "../lib/playback";

type Props = {
  manifest: Manifest;
  cursor: number;
  compact: boolean;                      // mobile: 60px, no timestamp track
  /** Frames with a held-out observation (holdout runs); marked on the index track. */
  truthIndices?: Set<number>;
  onSeek: (index: number) => void;
  onAction: (action: PlayerAction) => void;
  loadMeta: (index: number) => Promise<FrameMetadata | null>;
  peekMeta: (index: number) => FrameMetadata | null;
};

const THUMB_MIN_PX = 56;

/**
 * Three-track scrubber: frame index, timestamp, thumbnails. Every frame owns an
 * equal slot (see lib/playback), so the tracks and the playhead line up exactly.
 * It is one ARIA slider: click or drag anywhere to seek, or use the keyboard.
 */
export function Timeline({ manifest, cursor, compact, truthIndices, onSeek, onAction, loadMeta, peekMeta }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [, rerender] = useState(0);

  const frames = manifest.frames;
  const n = frames.length;

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // Fetch metadata for the hovered frame; re-render when it lands.
  useEffect(() => {
    if (hoverIndex === null || peekMeta(hoverIndex)) return;
    let live = true;
    loadMeta(hoverIndex).then(() => live && rerender((x) => x + 1));
    return () => {
      live = false;
    };
  }, [hoverIndex, loadMeta, peekMeta]);

  const fractionAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return (clientX - rect.left) / rect.width;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    onSeek(indexAtFraction(fractionAt(e.clientX), n));
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const i = indexAtFraction(fractionAt(e.clientX), n);
    if (dragging) onSeek(i);
    setHoverIndex(i);
  };
  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const action = keyToAction(e.key);
    if (!action) return;
    e.preventDefault();
    onAction(action);
  };

  const pct = (i: number) => `${slotCenter(i, n) * 100}%`;
  const thumbs = sampleIndices(n, Math.max(1, Math.floor(width / THUMB_MIN_PX)));
  const thumbWidth = thumbs.length ? Math.min(width / thumbs.length - 4, 96) : 0;
  const labels = sampleIndices(n, Math.max(2, Math.floor(width / (compact ? 64 : 80))));
  const hoverMeta = hoverIndex !== null ? peekMeta(hoverIndex) : null;
  const hoverFrame = hoverIndex !== null ? frames[hoverIndex] : null;
  const current = frames[cursor];

  return (
    <div className={`timeline ${compact ? "timeline--compact" : ""}`}>
      <div
        id="timeline"
        ref={trackRef}
        className="timeline__track brutal-focus"
        role="slider"
        tabIndex={0}
        aria-label="Frame timeline"
        aria-valuemin={0}
        aria-valuemax={Math.max(0, n - 1)}
        aria-valuenow={cursor}
        aria-valuetext={
          current
            ? `Frame ${cursor + 1} of ${n}, ${formatTimestamp(current.timestamp)}, ` +
              (current.synthetic ? "synthetic" : "observed")
            : "No frames"
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={() => !dragging && setHoverIndex(null)}
        onKeyDown={onKeyDown}
      >
        <div className="timeline__row timeline__row--index" aria-hidden="true">
          {n <= 400 &&
            frames.map((f, i) => (
              <span
                key={i}
                className={
                  `timeline__tick ${f.synthetic ? "timeline__tick--synthetic" : ""} ` +
                  `${truthIndices?.has(i) ? "timeline__tick--truth" : ""}`
                }
                style={{ left: pct(i) }}
              />
            ))}
          {labels.map((i) => (
            <span key={`l${i}`} className="timeline__label mono" style={{ left: pct(i) }}>
              {i + 1}
            </span>
          ))}
        </div>

        {!compact && (
          <div className="timeline__row timeline__row--time" aria-hidden="true">
            {labels.map((i) => (
              <span key={i} className="timeline__label mono" style={{ left: pct(i) }}>
                {formatClock(frames[i].timestamp)}
              </span>
            ))}
          </div>
        )}

        <div className="timeline__row timeline__row--thumbs" aria-hidden="true">
          {thumbWidth > 8 &&
            thumbs.map((i) => (
              <img
                key={i}
                className={`timeline__thumb ${frames[i].synthetic ? "timeline__thumb--synthetic" : ""}`}
                src={api.frameUrl(manifest.run_id, i)}
                loading="lazy"
                decoding="async"
                alt=""
                draggable={false}
                style={{ left: pct(i), width: thumbWidth }}
              />
            ))}
        </div>

        <span className="timeline__playhead" style={{ left: pct(cursor) }} aria-hidden="true" />

        {hoverIndex !== null && hoverFrame && !dragging && (
          <div
            className="timeline__tooltip brutal-card"
            role="tooltip"
            style={{ left: `clamp(110px, ${pct(hoverIndex)}, calc(100% - 110px))` }}
          >
            <div className="mono tooltip__time">{formatTimestamp(hoverFrame.timestamp)}</div>
            <dl className="kv kv--tight">
              <dt>Frame</dt>
              <dd className="mono">{hoverIndex + 1} · {hoverFrame.synthetic ? "synthetic" : "observed"}</dd>
              <dt>Sensor</dt>
              <dd>{manifest.sensor}</dd>
              <dt>Coverage</dt>
              <dd className="mono">{hoverMeta ? `${hoverMeta.coverage_pct.toFixed(1)}%` : "…"}</dd>
              {truthIndices && (
                <>
                  <dt>Truth</dt>
                  <dd>{truthIndices.has(hoverIndex) ? "held-out observation" : "—"}</dd>
                </>
              )}
              <dt>Cloud</dt>
              <dd><CloudBadge meta={hoverMeta} frames={frames} loading={!hoverMeta} /></dd>
            </dl>
          </div>
        )}
      </div>
      <p className="ribbon-key small muted">
        <span className="ribbon-key__item"><i className="ribbon-key__obs" aria-hidden="true" /> observed</span>
        <span className="ribbon-key__item"><i className="ribbon-key__syn" aria-hidden="true" /> synthetic (model-generated)</span>
        {truthIndices && truthIndices.size > 0 && (
          <span className="ribbon-key__item"><i className="ribbon-key__truth" aria-hidden="true" /> held-out truth</span>
        )}
        <span className="ribbon-key__note">Shows the frames in this run; it does not create new ones.</span>
      </p>
    </div>
  );
}
