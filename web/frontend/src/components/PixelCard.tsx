import { BrutalButton } from "./brutal";
import type { FieldSet } from "../hooks/useFields";
import { formatK, valueAt } from "../lib/fields";
import { formatLatLon } from "../lib/geo";

import { Icon } from "./Icon";
type Props = {
  x: number;
  y: number;
  lat: number | null;
  lon: number | null;
  fields: FieldSet;
  /** Position inside the positioned parent, in CSS px. */
  left: number;
  top: number;
  onClose: () => void;
};

/**
 * Pinned pixel readout: exact values from the raw fields (not the coloured PNG),
 * indexed [row, col] exactly as NumPy indexes the NetCDF.
 */
export function PixelCard({ x, y, lat, lon, fields, left, top, onClose }: Props) {
  const model = fields.model ? valueAt(fields.model, x, y) : NaN;
  const truth = fields.truth ? valueAt(fields.truth, x, y) : NaN;
  const fb = fields.farneback ? valueAt(fields.farneback, x, y) : NaN;
  const signed = (v: number) => (Number.isFinite(v) ? `${v >= 0 ? "+" : ""}${v.toFixed(2)} K` : "—");

  return (
    <div className="pixel-card brutal-card" style={{ left, top }} role="dialog" aria-label="Pixel values">
      <div className="pixel-card__head">
        <span className="mono small">row {y} · col {x}</span>
        <BrutalButton size="sm" onClick={onClose} aria-label="Close pixel readout"><Icon name="close" /></BrutalButton>
      </div>
      {lat !== null && lon !== null && <p className="mono small">{formatLatLon(lat, lon)}</p>}
      <dl className="kv kv--tight">
        <dt>Model</dt><dd className="mono" data-testid="px-model">{formatK(model)}</dd>
        {fields.truth && <><dt>Truth</dt><dd className="mono" data-testid="px-truth">{formatK(truth)}</dd></>}
        {fields.farneback && <><dt>Farnebäck</dt><dd className="mono">{formatK(fb)}</dd></>}
        {fields.truth && <><dt>Model err</dt><dd className="mono">{signed(model - truth)}</dd></>}
        {fields.truth && fields.farneback && <><dt>FB err</dt><dd className="mono">{signed(fb - truth)}</dd></>}
      </dl>
      {!fields.truth && <p className="small muted">No ground truth for this frame.</p>}
    </div>
  );
}
