import { useEffect, useRef, useState } from "react";
import { minGapMinutes, nearestFrame, positions, SPEEDS, utcLabel } from "../domain/time";
import { Glyph, Icon } from "../ui/icons";
import { density, labelled as labelledAt } from "./ticks";

export type TLFrame = { index: number; ms: number; synthetic: boolean; hasTruth: boolean };

type Props = {
  frames: TLFrame[];           // the frames currently in play (all, or observed only)
  current: number;             // frame index
  onSeek: (index: number) => void;
  playing: boolean; onPlay: (p: boolean) => void;
  speed: number; onSpeed: (s: number) => void;
  onStep: (d: -1 | 1) => void; onJump: (d: -1 | 1) => void;
  filter: "all" | "observed"; onFilter: (f: "all" | "observed") => void;
  demo: boolean;
  /** The frame playback is waiting for, while it is. */
  awaiting?: number | null;
};

export function Timeline(p: Props) {
  const track = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useEffect(() => {
    const el = track.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth)); ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const times = p.frames.map((f) => f.ms);
  const pos = positions(times);
  const cur = p.frames.find((f) => f.index === p.current);
  const curPos = cur ? pos[p.frames.indexOf(cur)] : 0;
  const gap = minGapMinutes(times);
  const curI = p.frames.findIndex((f) => f.index === p.current);
  const [hoverI, setHoverI] = useState<number | null>(null);

  const frameAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    return nearestFrame(times, (clientX - r.left) / r.width);
  };

  const seek = (clientX: number) => {
    const i = frameAt(clientX);
    if (i >= 0) { p.onSeek(p.frames[i].index); setHoverI(i); }
  };
  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    seek(e.clientX);
    const move = (ev: PointerEvent) => seek(ev.clientX);
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      if (ev.pointerType !== "mouse") setHoverI(null); // a finger leaves nothing to hover
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); p.onStep(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); p.onStep(1); }
    else if (e.key === "Home") { e.preventDefault(); p.onSeek(p.frames[0].index); }
    else if (e.key === "End") { e.preventDefault(); p.onSeek(p.frames[p.frames.length - 1].index); }
    else if (e.key === "PageUp" || e.key === "PageDown") { // an hour at a time through a long run
      e.preventDefault();
      if (curI < 0) return;
      const to = times[curI] + (e.key === "PageUp" ? 3600000 : -3600000);
      p.onSeek(p.frames[nearestFrame(times, (to - times[0]) / Math.max(1, times[times.length - 1] - times[0]))].index);
    }
  };

  const labelled = labelledAt(times, width, curI);
  const hovered = hoverI !== null ? p.frames[hoverI] : undefined;
  const kind = (f: TLFrame) => (f.synthetic ? "synthetic" : "observed");

  return (
    <div className="tl" data-testid="timeline">
      <div className="tl-top">
        <div className="tl-now" aria-live="polite">
          <b className="mono" data-testid="tl-time">{cur ? utcLabel(cur.ms) : "—"}</b>
          <div className="tl-meta">
            <span className="tl-kind">{cur && <><Glyph role={kind(cur)} />{kind(cur)}</>}<i className="tl-date hide-md">{cur ? utcLabel(cur.ms, true).slice(0, 10) : ""}{p.demo ? " · demo epoch" : ""}</i></span>
            <span>{cur ? `frame ${curI + 1}/${p.frames.length}` : ""}{gap > 0 && <span className="no-sm"> · {gap} min steps</span>}{p.awaiting != null && <span className="tl-wait no-sm"> · buffering</span>}</span>
          </div>
        </div>
        <div className="transport" role="group" aria-label="Playback">
          <button className="btn" aria-label="Previous observation" title="Previous observed frame (Shift+←)" onClick={() => p.onJump(-1)}>{Icon.prevObs}</button>
          <button className="btn" aria-label="Previous frame" title="Previous frame (←)" onClick={() => p.onStep(-1)}>{Icon.prev}</button>
          <button className="btn play" aria-label={p.playing ? "Pause" : "Play"} title="Play / pause (Space)" onClick={() => p.onPlay(!p.playing)}>{p.playing ? Icon.pause : Icon.play}</button>
          <button className="btn" aria-label="Next frame" title="Next frame (→)" onClick={() => p.onStep(1)}>{Icon.next}</button>
          <button className="btn" aria-label="Next observation" title="Next observed frame (Shift+→)" onClick={() => p.onJump(1)}>{Icon.nextObs}</button>
        </div>
        <button className="btn cyc only-sm" aria-label={`Speed ${p.speed}x, tap to change`} onClick={() => p.onSpeed(SPEEDS[(SPEEDS.indexOf(p.speed as never) + 1) % SPEEDS.length])}>{p.speed}×</button>
        <button className="btn cyc only-sm" aria-label={`Showing ${p.filter} frames, tap to change`} onClick={() => p.onFilter(p.filter === "all" ? "observed" : "all")}>{p.filter === "all" ? "All" : "Obs"}</button>
        <div className="tl-ctl">
          <div className="seg fit no-sm" role="group" aria-label="Playback speed">
            {SPEEDS.map((s) => <button key={s} aria-pressed={p.speed === s} onClick={() => p.onSpeed(s)}>{s}×</button>)}
          </div>
          <div className="seg fit no-sm" role="group" aria-label="Frames to play">
            <button aria-pressed={p.filter === "all"} onClick={() => p.onFilter("all")} title="Observed and synthetic frames">All</button>
            <button aria-pressed={p.filter === "observed"} onClick={() => p.onFilter("observed")} title="Only real observations">Observed</button>
          </div>
          <div className="legend" aria-label="Legend">
            <span><Glyph role="observed" />observed</span>
            <span><Glyph role="synthetic" />synthetic</span>
            <span><Glyph role="truth" />held-out truth</span>
          </div>
        </div>
      </div>

      <div ref={track} className="track" role="slider" tabIndex={0} aria-label="Timeline" aria-orientation="horizontal"
        aria-valuemin={0} aria-valuemax={Math.max(0, p.frames.length - 1)} aria-valuenow={Math.max(0, curI)}
        aria-valuetext={cur ? `${utcLabel(cur.ms)}, ${kind(cur)}` : ""} data-density={density(p.frames.length, width)}
        onPointerDown={down} onKeyDown={key} data-testid="track"
        onPointerMove={(e) => { if (e.pointerType === "mouse") setHoverI(frameAt(e.clientX)); }} onPointerLeave={(e) => { if (e.buttons === 0) setHoverI(null); }}>
        <i className="axis" />
        {p.frames.map((f, i) => (
          <span key={f.index}>
            <i className={`tk ${f.synthetic ? "syn" : "obs"}${f.index === p.current ? " cur" : ""}${f.index === p.awaiting ? " awaited" : ""}`} style={{ left: `${pos[i] * 100}%` }} data-testid={f.synthetic ? "tick-syn" : "tick-obs"} />
            {f.hasTruth && <i className="tk truth" style={{ left: `${pos[i] * 100}%` }} data-testid="tick-truth" />}
            {labelled.has(i) && (
              <i className={`tk lab ${f.index === p.current ? "on" : ""}`} style={{ left: `${pos[i] * 100}%`, fontStyle: "normal" }}>{utcLabel(f.ms).slice(0, 5)}</i>
            )}
          </span>
        ))}
        <i className="playhead" style={{ left: `${curPos * 100}%` }} data-testid="playhead" />
        {hovered && (
          <span className="tl-preview" data-testid="tl-preview" aria-hidden="true" style={{ left: `clamp(84px, ${pos[hoverI!] * 100}%, calc(100% - 84px))` }}>
            <Glyph role={kind(hovered)} /><b>{utcLabel(hovered.ms)}</b>{kind(hovered)} · {hoverI! + 1}/{p.frames.length}
          </span>
        )}
      </div>
    </div>
  );
}
