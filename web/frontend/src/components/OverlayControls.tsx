import { Crosshair } from "lucide-react";
import { Button, SegmentedControl, Select } from "./ui";
import { COLORMAPS, type ColormapName } from "../lib/colormaps";
import type { OverlayKind, OverlayState } from "../lib/overlay";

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
};

/**
 * The viewer toolbar. One segmented control, so exactly one overlay is ever
 * active; an overlay whose data this run lacks stays visible but disabled, with
 * the reason on the control itself.
 */
export function OverlayControls({
  state, onChange, errorUnavailable, varianceUnavailable, flowUnavailable, inspecting, onInspect,
}: Props) {
  const active = state.kind !== "none";

  return (
    <div className="viewer__toolbar">
      <SegmentedControl<OverlayKind>
        label="Canvas overlay"
        value={state.kind}
        onChange={(kind) => onChange({ ...state, kind })}
        options={[
          { value: "none", label: "Imagery" },
          { value: "error", label: "Error", unavailable: errorUnavailable ?? undefined },
          { value: "variance", label: "σ", unavailable: varianceUnavailable ?? undefined },
          { value: "flow", label: "Flow", unavailable: flowUnavailable ?? undefined },
        ]}
      />

      <label className="range-field">
        <span className="label">Opacity</span>
        <input
          id="overlay-opacity"
          className="range"
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(state.opacity * 100)}
          disabled={!active}
          onChange={(e) => onChange({ ...state, opacity: Number(e.target.value) / 100 })}
          onKeyDown={(e) => e.stopPropagation()}
          aria-valuetext={`${Math.round(state.opacity * 100)}%`}
        />
        <span className="range-field__value">{Math.round(state.opacity * 100)}%</span>
      </label>

      <label className="range-field">
        <span className="label">Colormap</span>
        <Select
          id="overlay-colormap"
          value={state.colormap}
          disabled={!active}
          onChange={(e) => onChange({ ...state, colormap: e.target.value as ColormapName })}
        >
          {COLORMAPS.map((c) => (
            <option key={c.id} value={c.id}>{c.label}{c.diverging ? " (signed)" : ""}</option>
          ))}
        </Select>
      </label>

      <Button
        size="sm"
        variant={inspecting ? "secondary" : "ghost"}
        pressed={inspecting}
        onClick={() => onInspect(!inspecting)}
      >
        <Crosshair size={14} /> Inspect pixel
      </Button>
    </div>
  );
}
