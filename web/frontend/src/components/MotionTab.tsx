import { useMemo, useState } from "react";
import { BrutalBadge, BrutalButton, BrutalPanel } from "./brutal";
import { WindMap, type WindLayer } from "./WindMap";
import { useAmv } from "../hooks/useAmv";
import type { Manifest, WindSet } from "../lib/api";
import type { BBox } from "../lib/geo";
import { formatTimestamp } from "../lib/playback";
import { TableScroll } from "./TableScroll";

type Props = {
  manifest: Manifest;
  shown: number;
  bbox: BBox | null;
  theme: "light" | "dark";
  onSeek: (index: number) => void;
};

const SET_LABELS: Record<WindSet["label"], { title: string; detail: string; token: string }> = {
  observed: {
    title: "Observed pair",
    detail: "tracked across the two observations the model was given — the cadence without this project",
    token: "--c-neutral",
  },
  model: {
    title: "Model frame",
    detail: "tracked from the first observation to the synthetic frame",
    token: "--c-synthetic",
  },
  truth: {
    title: "Held-out truth",
    detail: "the same, using the real observation — the best any interpolation could do",
    token: "--c-truth",
  },
};

const fmt = (v: number | null | undefined, digits = 2, unit = "") =>
  v == null ? "—" : `${v.toFixed(digits)}${unit}`;

/**
 * Wind validation: do the interpolated frames yield the winds a real observation
 * would? Derived winds are scored against NOAA's own operational product for the
 * same scene, which is a different question from how the frame looks.
 */
export function MotionTab({ manifest, shown, bbox, theme, onSeek }: Props) {
  const frame = manifest.frames[shown];
  const synthetic = Boolean(frame?.synthetic);
  const { data, loading } = useAmv(manifest.run_id, shown, synthetic);
  const [visible, setVisible] = useState<Record<string, boolean>>({
    model: true, observed: false, truth: false, reference: true,
  });

  const layers: WindLayer[] = useMemo(() => {
    if (!data) return [];
    const derived = data.sets.map((s) => ({
      id: s.label,
      label: SET_LABELS[s.label].title,
      winds: s.winds,
      token: SET_LABELS[s.label].token,
      visible: visible[s.label] ?? false,
    }));
    return [
      ...derived,
      {
        id: "reference",
        label: "NOAA operational",
        winds: data.reference.winds,
        token: "--c-reference",
        visible: visible.reference ?? true,
      },
    ];
  }, [data, visible]);

  if (!synthetic) {
    const nextSynthetic = manifest.frames.find((f) => f.index > shown && f.synthetic)?.index;
    return (
      <BrutalPanel title="Wind validation">
        <p>
          Frame {shown + 1} is an observation the model was given, so there is no interpolated
          wind field to check. Step to a synthetic frame.
        </p>
        {nextSynthetic !== undefined && (
          <BrutalButton tone="model" onClick={() => onSeek(nextSynthetic)}>
            Go to frame {nextSynthetic + 1}
          </BrutalButton>
        )}
      </BrutalPanel>
    );
  }

  if (loading || !data) {
    return (
      <BrutalPanel title="Wind validation">
        <p className="muted">
          {loading ? "Tracking cloud motion across the full frame…" : "No wind report for this frame."}
        </p>
      </BrutalPanel>
    );
  }

  const best = data.sets.reduce<WindSet | null>((winner, s) => {
    const rmse = s.comparison.vector_rmse;
    if (rmse == null) return winner;
    return !winner || rmse < (winner.comparison.vector_rmse ?? Infinity) ? s : winner;
  }, null);

  return (
    <div className="motion">
      <BrutalPanel
        title={`Winds at ${formatTimestamp(data.timestamp)}`}
        actions={
          data.reference.source ? (
            <BrutalBadge tone="header">{data.reference.count} operational winds</BrutalBadge>
          ) : (
            <BrutalBadge tone="warning">no operational reference</BrutalBadge>
          )
        }
      >
        {data.reference.note ? (
          <p className="muted">{data.reference.note}</p>
        ) : (
          <p className="small muted">
            Reference: {data.reference.product}, <code>{data.reference.source}</code>
          </p>
        )}

        <TableScroll label="Wind comparison with the reference">
          <table className="brutal-table">
            <thead>
              <tr>
                <th scope="col">Winds from</th><th scope="col">Vectors</th><th scope="col">Mean speed</th>
                <th scope="col">Matched</th><th scope="col">Speed bias</th>
                <th scope="col">Direction MAE</th><th scope="col">Vector RMSE</th>
              </tr>
            </thead>
            <tbody>
              {data.sets.map((s) => (
                <tr key={s.label}>
                  <th scope="row">{SET_LABELS[s.label].title}</th>
                  <td>{s.count}</td>
                  <td>{fmt(s.mean_speed, 1, " m/s")}</td>
                  <td>{s.comparison.matched}</td>
                  <td>{fmt(s.comparison.speed_bias, 2, " m/s")}</td>
                  <td>{fmt(s.comparison.direction_mae, 1, "°")}</td>
                  <td className={best?.label === s.label ? "win" : undefined}>
                    {fmt(s.comparison.vector_rmse, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
        <p className="small muted">
          All three are tracked the same way, on the regridded 4 km field with no height
          assignment, so each is slower than the operational product. The comparison between
          them is the result: it says how much of a real observation’s wind information the
          synthetic frame carries.
        </p>
      </BrutalPanel>

      <BrutalPanel
        title="Wind fields"
        actions={
          <div className="pill-group" role="group" aria-label="Wind layers">
            {layers.map((l) => (
              <BrutalButton
                key={l.id}
                size="sm"
                pressed={l.visible}
                onClick={() => setVisible((v) => ({ ...v, [l.id]: !l.visible }))}
              >
                {l.label} ({l.winds.length})
              </BrutalButton>
            ))}
          </div>
        }
      >
        <div className="motion__maps">
          <figure className="motion__map">
            <figcaption className="brutal-card__title">Derived + selected layers</figcaption>
            <WindMap
              layers={layers.filter((l) => l.id !== "reference")}
              bbox={bbox}
              theme={theme}
              ariaLabel="Map of winds derived from the frames"
            />
          </figure>
          <figure className="motion__map">
            <figcaption className="brutal-card__title">NOAA operational</figcaption>
            <WindMap
              layers={layers.filter((l) => l.id === "reference")}
              bbox={bbox}
              theme={theme}
              ariaLabel="Map of NOAA operational derived motion winds"
            />
          </figure>
        </div>
        <p className="small muted">
          Arrows point the way the air moves and are drawn one per {data.step_px} pixels;
          the reference map draws an even sample of {data.reference.winds.length} of
          {" "}{data.reference.count} winds, all of which are scored.
        </p>
      </BrutalPanel>
    </div>
  );
}
