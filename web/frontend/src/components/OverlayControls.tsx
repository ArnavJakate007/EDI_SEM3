import { useRef, type KeyboardEvent } from "react";
import { BrutalButton, BrutalSelect } from "./brutal";
import { COLORMAPS, type ColormapName } from "../lib/colormaps";
import type { OverlayKind, OverlayState } from "../lib/overlay";

import { Icon } from "./Icon";
type Option = { id: OverlayKind; label: string; unavailable?: string };

type Props = {
  state: OverlayState;
  onChange: (next: OverlayState) => void;
  /** Why the error overlay cannot show for the current frame, or null if it can. */
  errorUnavailable: string | null;
  /** Same, for the variance overlay. */
  varianceUnavailable: string | null;
  /** Same, for the flow overlay. */
  flowUnavailable: string | null;
  inspecting: boolean;
  onInspect: (on: boolean) => void;
  /** The run's storm best track, drawn over whichever overlay is on. Absent: no storm. */
  track?: { on: boolean; onToggle: (on: boolean) => void };
};

/**
 * Shared overlay controls: one radio group (so exactly one overlay is ever active),
 * an opacity slider and a colormap picker limited to the four perceptually-uniform
 * maps. An overlay whose data this run does not have is listed but disabled, with
 * the reason on the control itself.
 */
export function OverlayControls({
  state, onChange, errorUnavailable, varianceUnavailable, flowUnavailable, inspecting, onInspect, track,
}: Props) {
  const options: Option[] = [
    { id: "none", label: "None" },
    { id: "error", label: "Error", unavailable: errorUnavailable ?? undefined },
    { id: "advantage", label: "Advantage", unavailable: errorUnavailable ?? undefined },
    { id: "variance", label: "σ", unavailable: varianceUnavailable ?? undefined },
    { id: "flow", label: "Flow", unavailable: flowUnavailable ?? undefined },
  ];
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const enabled = options.filter((o) => !o.unavailable);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();          // arrows move within the group, not the timeline
    const at = enabled.findIndex((o) => o.id === state.kind);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const next = enabled[(at + step + enabled.length) % enabled.length];
    onChange({ ...state, kind: next.id });
    refs.current[options.indexOf(next)]?.focus();
  };

  return (
    <div className="overlay-controls">
      <div className="pill-group" role="radiogroup" aria-label="Canvas overlay">
        {options.map((o, i) => {
          const checked = state.kind === o.id;
          return (
            <BrutalButton
              key={o.id}
              ref={(el: HTMLButtonElement | null) => { refs.current[i] = el; }}
              size="sm"
              role="radio"
              aria-checked={checked}
              aria-disabled={o.unavailable ? true : undefined}
              title={o.unavailable}
              tabIndex={checked ? 0 : -1}
              tone={checked ? "inverted" : "default"}
              onClick={() => !o.unavailable && onChange({ ...state, kind: o.id })}
              onKeyDown={onKeyDown}
            >
              {o.label}
            </BrutalButton>
          );
        })}
      </div>

      <label className="range-field">
        <span className="label">Opacity</span>
        <input
          id="overlay-opacity"
          className="brutal-range"
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(state.opacity * 100)}
          disabled={state.kind === "none"}
          onChange={(e) => onChange({ ...state, opacity: Number(e.target.value) / 100 })}
          onKeyDown={(e) => e.stopPropagation()}
          aria-valuetext={`${Math.round(state.opacity * 100)}%`}
        />
        <span className="mono small range-field__value">{Math.round(state.opacity * 100)}%</span>
      </label>

      <label className="range-field">
        <span className="label">Colormap</span>
        <BrutalSelect
          id="overlay-colormap"
          value={state.colormap}
          disabled={state.kind === "none"}
          onChange={(e) => onChange({ ...state, colormap: e.target.value as ColormapName })}
        >
          {COLORMAPS.map((c) => (
            <option key={c.id} value={c.id}>{c.label}{c.diverging ? " (signed)" : ""}</option>
          ))}
        </BrutalSelect>
      </label>

      {track && (
        <BrutalButton size="sm" pressed={track.on} onClick={() => track.onToggle(!track.on)}>
          Storm track
        </BrutalButton>
      )}

      <BrutalButton size="sm" pressed={inspecting} onClick={() => onInspect(!inspecting)}>
        <Icon name="inspect" />Pixel inspector
      </BrutalButton>
    </div>
  );
}
