import { useEffect, useRef } from "react";
import L from "leaflet";
import type { Wind } from "../lib/api";
import { graticule, loadBasemap, shiftLon, type Basemap } from "../lib/basemap";
import type { BBox } from "../lib/geo";

export type WindLayer = {
  id: string;
  label: string;
  winds: Wind[];
  /** CSS colour token name, e.g. "--c-synthetic". */
  token: string;
  visible: boolean;
};

type Props = {
  layers: WindLayer[];
  bbox: BBox | null;
  theme: "light" | "dark";
  height?: number;
  ariaLabel: string;
};

/** Degrees of latitude drawn per m/s. 20 m/s then spans about 1 degree. */
const DEGREES_PER_MS = 0.05;

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** An arrow from the wind's position, pointing the way the air is moving. */
function arrow(w: Wind): Array<[number, number]> {
  const dLat = w.v * DEGREES_PER_MS;
  const dLon = (w.u * DEGREES_PER_MS) / Math.max(0.2, Math.cos((w.lat * Math.PI) / 180));
  const tipLat = w.lat + dLat;
  const tipLon = w.lon + dLon;
  const angle = Math.atan2(dLat, dLon);
  const head = Math.hypot(dLat, dLon) * 0.3;
  const barb = (offset: number): [number, number] => [
    tipLat - head * Math.sin(angle + offset),
    tipLon - head * Math.cos(angle + offset),
  ];
  // One polyline: shaft, then back down the shaft to draw each barb.
  return [
    [w.lat, w.lon], [tipLat, tipLon], barb(-Math.PI / 6), [tipLat, tipLon], barb(Math.PI / 6),
  ];
}

/**
 * Wind vectors over the bundled Natural Earth basemap. Arrows point the way the
 * air moves (the meteorological "direction" is where it comes from, the opposite).
 */
export function WindMap({ layers, bbox, theme, height = 340, ariaLabel }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const base = useRef<L.LayerGroup | null>(null);
  const windLayers = useRef<Map<string, L.LayerGroup>>(new Map());
  const basemap = useRef<Basemap | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      zoomControl: true, attributionControl: true, scrollWheelZoom: false,
      zoomAnimation: false, fadeAnimation: false, minZoom: 1, maxZoom: 8,
    });
    m.attributionControl.setPrefix(false);
    m.attributionControl.addAttribution("Natural Earth");
    // A dedicated pane below the overlay pane keeps the basemap under the vectors
    // however they are added or redrawn.
    m.createPane("basemap").style.zIndex = "350";
    m.setView([20, -80], 3);
    map.current = m;
    loadBasemap().then((data) => {
      basemap.current = data;
      drawBase();
    });
    const ro = new ResizeObserver(() => m.invalidateSize({ animate: false }));
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      windLayers.current.clear();
    };
  }, []);

  const drawBase = () => {
    const m = map.current;
    if (!m || !basemap.current) return;
    base.current?.remove();
    const line = token("--map-line");
    const group = L.layerGroup();
    L.polyline(graticule(10), {
      color: line, weight: 0.5, opacity: 0.3, interactive: false, pane: "basemap",
    }).addTo(group);
    for (const dLon of [-360, 0, 360]) {
      L.geoJSON(shiftLon(basemap.current.land, dLon), {
        style: { color: line, weight: 1.2, fillColor: token("--map-land"), fillOpacity: 1 },
        interactive: false,
        pane: "basemap",
      }).addTo(group);
    }
    group.addTo(m);
    base.current = group;
  };

  useEffect(drawBase, [theme]);

  // Vectors, redrawn when the data, visibility or theme changes.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    for (const [id, layer] of windLayers.current) {
      layer.remove();
      windLayers.current.delete(id);
    }
    for (const layer of layers) {
      if (!layer.visible || !layer.winds.length) continue;
      const colour = token(layer.token);
      const group = L.layerGroup();
      for (const w of layer.winds) {
        L.polyline(arrow(w), {
          color: colour, weight: 1.6, opacity: 0.95, interactive: false,
        }).addTo(group);
      }
      group.addTo(m);
      windLayers.current.set(layer.id, group);
    }
  }, [layers, theme]);

  useEffect(() => {
    const m = map.current;
    if (!m || !bbox) return;
    m.invalidateSize({ animate: false });
    m.fitBounds(L.latLngBounds([bbox[1], bbox[0]], [bbox[3], bbox[2]]), {
      padding: [10, 10], animate: false,
    });
  }, [bbox]);

  // role="group" rather than "img": the map holds Leaflet's own zoom controls.
  return <div ref={el} className="wind-map" style={{ height }} role="group" aria-label={ariaLabel} />;
}
