import { useEffect, useRef } from "react";
import { lut, LUT_SIZE, type ColormapName } from "../lib/colormaps";

type Props = { colormap: ColormapName; vmin: number; vmax: number; label: string; units?: string };

/**
 * Legend for a canvas overlay: the colormap as flat 1px stripes (drawn, not a CSS
 * gradient) with its value range. Every overlay shows one, so no colour on the
 * canvas is ever without its scale.
 */
export function Colorbar({ colormap, vmin, vmax, label, units = "K" }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const table = lut(colormap);
    for (let i = 0; i < LUT_SIZE; i += 1) {
      ctx.fillStyle = `rgb(${table[i * 3]}, ${table[i * 3 + 1]}, ${table[i * 3 + 2]})`;
      ctx.fillRect(i, 0, 1, 1);
    }
  }, [colormap]);

  const mid = (vmin + vmax) / 2;
  const fmt = (v: number) => `${v > 0 && vmin < 0 ? "+" : ""}${v.toFixed(0)}`;
  return (
    <figure className="colorbar" aria-label={`${label}: ${vmin} to ${vmax} ${units}`}>
      <figcaption className="colorbar__label">{label}</figcaption>
      <canvas ref={ref} className="colorbar__bar" width={LUT_SIZE} height={1} aria-hidden="true" />
      <div className="colorbar__ticks mono" aria-hidden="true">
        <span>{fmt(vmin)}</span>
        <span>{fmt(mid)}</span>
        <span>{fmt(vmax)} {units}</span>
      </div>
    </figure>
  );
}
