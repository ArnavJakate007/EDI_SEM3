import { useEffect, useRef, useState } from "react";
import { Overlay } from "./Overlay";
import type { FieldSet } from "../hooks/useFields";
import { formatK, regionError, regionStats, valueAt, type Field, type Rect } from "../lib/fields";
import { formatLatLon, pixelToLatLon, type BBox } from "../lib/geo";

type Crop = { key: string; title: string; source: CanvasImageSource | null };

type Props = {
  region: Rect | null;
  onClose: () => void;
  crops: Crop[];
  fields: FieldSet;
  bbox: BBox | null;
  width: number;
  height: number;
};

const CROP_MAX = 512;

function CropCanvas({ source, region, hover, onHover }: {
  source: CanvasImageSource | null;
  region: Rect;
  hover: { x: number; y: number } | null;
  onHover: (p: { x: number; y: number } | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = region.x1 - region.x0;
  const h = region.y1 - region.y0;
  const scale = CROP_MAX / Math.max(w, h);
  const cw = Math.round(w * scale);
  const ch = Math.round(h * scale);

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);
    if (!source) return;
    ctx.imageSmoothingEnabled = false;       // show real pixels, not interpolated ones
    ctx.drawImage(source, region.x0, region.y0, w, h, 0, 0, cw, ch);
    if (hover) {
      // Two rings, dark inside and light outside, so the cursor stays visible over
      // both bright cloud top and dark ocean. These are imagery colours, not chrome:
      // they must hold against the frame, so they do not follow the theme.
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#134E4A";
      ctx.strokeRect((hover.x - region.x0) * scale, (hover.y - region.y0) * scale, scale, scale);
      ctx.strokeStyle = "#FFFFFF";
      ctx.strokeRect((hover.x - region.x0) * scale - 2, (hover.y - region.y0) * scale - 2, scale + 4, scale + 4);
    }
  }, [source, region, hover, cw, ch, w, h, scale]);

  return (
    <canvas
      ref={ref}
      width={cw}
      height={ch}
      className="crop__canvas"
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const x = region.x0 + Math.floor(((e.clientX - r.left) / r.width) * w);
        const y = region.y0 + Math.floor(((e.clientY - r.top) / r.height) * h);
        onHover({ x, y });
      }}
      onPointerLeave={() => onHover(null)}
    />
  );
}

/** Region inspector: the same crop of truth / model / Farneback, with statistics. */
export function CropModal({ region, onClose, crops, fields, bbox, width, height }: Props) {
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  if (!region) return null;

  const corner = (x: number, y: number) => {
    if (!bbox) return "";
    const p = pixelToLatLon(x, y, width, height, bbox);
    return formatLatLon(p.lat, p.lon);
  };
  const series: Array<[string, Field | undefined]> = [
    ["Truth", fields.truth], ["Model", fields.model], ["Farnebäck", fields.farneback],
  ];

  return (
    <Overlay open onClose={onClose} title="Region inspector" variant="dialog">
      <p className="mono small">
        rows {region.y0}–{region.y1 - 1} · cols {region.x0}–{region.x1 - 1} ·{""}
        {region.x1 - region.x0}×{region.y1 - region.y0} px
        {bbox && <> · {corner(region.x0, region.y0)} → {corner(region.x1 - 1, region.y1 - 1)}</>}
      </p>

      <div className="crop__grid">
        {crops.map((c) => (
          <figure key={c.key} className="crop card">
            <figcaption className="card__title">{c.title}</figcaption>
            <CropCanvas source={c.source} region={region} hover={hover} onHover={setHover} />
          </figure>
        ))}
      </div>

      <p className="mono small crop__hover" aria-live="off">
        {hover
          ? `row ${hover.y} · col ${hover.x} — ` + series
              .map(([name, f]) => `${name} ${f ? formatK(valueAt(f, hover.x, hover.y)) : "n/a"}`)
              .join(" · ")
          : "Hover a crop to read all three values at one pixel."}
      </p>

      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr><th scope="col">Series</th><th scope="col">Mean</th><th scope="col">Min</th><th scope="col">Max</th>
              <th scope="col">RMSE vs truth</th><th scope="col">Bias vs truth</th></tr>
          </thead>
          <tbody>
            {series.map(([name, f]) => {
              if (!f) return (
                <tr key={name}><th scope="row">{name}</th><td colSpan={5}>not available</td></tr>
              );
              const s = regionStats(f, region);
              const e = fields.truth && name !== "Truth" ? regionError(f, fields.truth, region) : null;
              return (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{formatK(s.mean)}</td><td>{formatK(s.min)}</td><td>{formatK(s.max)}</td>
                  <td>{e ? formatK(e.rmse) : "—"}</td>
                  <td>{e ? `${e.bias >= 0 ? "+" : ""}${formatK(e.bias)}` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Overlay>
  );
}
