import { useEffect, useRef } from "react";
import L from "leaflet";
import { BrutalCard } from "./brutal";
import type { HoverPoint } from "./FramePlayer";
import { footprintRing, type BBox } from "../lib/geo";

type Props = {
  bbox: BBox | null;
  subLon: number | null;
  sensor: string;
  hover: HoverPoint | null;
  /** Re-read colours when the theme flips. */
  theme: "light" | "dark";
};

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Half-width, in frame pixels, of the box highlighted around the hovered point. */
const HOVER_HALF_PX = 16;

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Mini geographic context: the frame's extent, the satellite's 80-degree-zenith
 * coverage limit, and the region under the cursor on the main frame.
 */
export function GeoMap({ bbox, subLon, sensor, hover, theme }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{ extent?: L.Rectangle; footprint?: L.Polyline; hover?: L.Rectangle }>({});

  // Create once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      zoomControl: true,
      attributionControl: true,
      worldCopyJump: false,
      scrollWheelZoom: false,       // don't hijack page scroll in a 200px card
      // No zoom/fade animation: a fit issued while the card is still sizing
      // otherwise leaves tiles and vectors at different zooms, and a flat
      // brutalist UI has no use for the easing anyway.
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    });
    m.attributionControl.setPrefix(false);
    // CARTO's "light_all" basemap (the spec's choice) now requires an API key and
    // stamps "API KEY REQUIRED" into every tile without one, so the keyless
    // OpenStreetMap standard tiles are used instead. Swap TILE_URL back once a
    // CARTO key is available.
    L.tileLayer(TILE_URL, {
      maxZoom: 12,
      attribution: TILE_ATTRIBUTION,
    }).addTo(m);
    m.setView([0, 0], 1);
    map.current = m;

    const ro = new ResizeObserver(() => m.invalidateSize({ animate: false }));
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      layers.current = {};
    };
  }, []);

  // Extent + footprint: redraw when the run or theme changes.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    layers.current.extent?.remove();
    layers.current.footprint?.remove();
    if (!bbox) return;

    const [minLon, minLat, maxLon, maxLat] = bbox;
    const bounds = L.latLngBounds([minLat, minLon], [maxLat, maxLon]);
    layers.current.extent = L.rectangle(bounds, {
      color: "#000000",           // the basemap is always light, so black reads in both themes
      weight: 3,
      fill: false,
      interactive: false,
    }).addTo(m);

    if (subLon !== null) {
      layers.current.footprint = L.polyline(footprintRing(subLon), {
        color: token("--critical") || "#FF5C5C",
        weight: 2,
        dashArray: "6 5",
        interactive: false,
      }).addTo(m);
    }
    m.invalidateSize({ animate: false });
    m.fitBounds(bounds, { padding: [8, 8], animate: false });
  }, [bbox, subLon, theme]);

  // Hover highlight: a box of frame pixels around the pointer.
  useEffect(() => {
    const m = map.current;
    layers.current.hover?.remove();
    layers.current.hover = undefined;
    if (!m || !hover || !bbox) return;
    const [minLon, minLat, maxLon, maxLat] = bbox;
    const dLon = ((maxLon - minLon) / hover.width) * HOVER_HALF_PX;
    const dLat = ((maxLat - minLat) / hover.height) * HOVER_HALF_PX;
    layers.current.hover = L.rectangle(
      [[hover.lat - dLat, hover.lon - dLon], [hover.lat + dLat, hover.lon + dLon]],
      {
        color: "#000000",
        weight: 2,
        fillColor: token("--baseline") || "#FFB800",
        fillOpacity: 1,
        interactive: false,
      },
    ).addTo(m);
  }, [hover, bbox]);

  return (
    <BrutalCard title="Location" className="geo-card">
      <div
        ref={el}
        className="geo-map"
        role="img"
        aria-label={
          bbox
            ? `Map of the frame extent, ${bbox[1].toFixed(1)} to ${bbox[3].toFixed(1)} latitude, ` +
              `${bbox[0].toFixed(1)} to ${bbox[2].toFixed(1)} longitude`
            : "Map: frame extent not loaded"
        }
      />
      <ul className="geo-legend">
        <li><span className="geo-legend__extent" aria-hidden="true" /> Frame extent</li>
        {subLon !== null ? (
          <li>
            <span className="geo-legend__footprint" aria-hidden="true" /> 80° zenith limit ·{" "}
            {Math.abs(subLon).toFixed(1)}°{subLon < 0 ? "W" : "E"}
          </li>
        ) : (
          <li className="muted">No coverage outline: sub-satellite longitude unknown for {sensor}</li>
        )}
        <li><span className="geo-legend__hover" aria-hidden="true" /> Under cursor</li>
      </ul>
    </BrutalCard>
  );
}
