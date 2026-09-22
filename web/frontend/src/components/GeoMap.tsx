import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { BrutalCard } from "./brutal";
import type { HoverPoint } from "./FramePlayer";
import { footprintRing, type BBox } from "../lib/geo";
import { graticule, loadBasemap, shiftLon, type Basemap } from "../lib/basemap";

type Props = {
  bbox: BBox | null;
  subLon: number | null;
  sensor: string;
  hover: HoverPoint | null;
  /** Re-read colours when the theme flips. */
  theme: "light" | "dark";
};

/** Half-width, in frame pixels, of the box highlighted around the hovered point. */
const HOVER_HALF_PX = 16;

/** Land is drawn at -360/0/+360 so a footprint that crosses the antimeridian still has coast under it. */
const WORLD_COPIES = [-360, 0, 360];

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Mini geographic context: the frame's extent, the satellite's 80-degree-zenith
 * coverage limit, and the region under the cursor on the main frame.
 *
 * The basemap is Natural Earth vector data bundled with the app -- no tile server,
 * no API key, no third-party request -- and it follows the theme like everything else.
 */
export function GeoMap({ bbox, subLon, sensor, hover, theme }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layers = useRef<{
    base?: L.LayerGroup; extent?: L.Rectangle; footprint?: L.Polyline; hover?: L.Rectangle;
  }>({});
  const [basemap, setBasemap] = useState<Basemap | null>(null);
  const [basemapFailed, setBasemapFailed] = useState(false);

  // Create once.
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      zoomControl: true,
      attributionControl: true,
      worldCopyJump: false,
      scrollWheelZoom: false,       // don't hijack page scroll in a 200px card
      // No zoom/fade animation: a fit issued while the card is still sizing
      // otherwise leaves layers at different zooms, and a flat brutalist UI has no
      // use for the easing anyway.
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      minZoom: 1,
      maxZoom: 7,                   // 1:110m data has nothing to show beyond this
    });
    m.attributionControl.setPrefix(false);
    m.attributionControl.addAttribution("Natural Earth");
    m.setView([0, 0], 1);
    map.current = m;

    loadBasemap().then(setBasemap, () => setBasemapFailed(true));

    const ro = new ResizeObserver(() => m.invalidateSize({ animate: false }));
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      layers.current = {};
    };
  }, []);

  // Basemap: land, borders, graticule -- restyled on theme change.
  useEffect(() => {
    const m = map.current;
    if (!m || !basemap) return;
    layers.current.base?.remove();

    const line = token("--map-line");
    const group = L.layerGroup();
    L.polyline(graticule(10), {
      color: line, weight: 0.5, opacity: 0.35, interactive: false,
    }).addTo(group);
    for (const dLon of WORLD_COPIES) {
      L.geoJSON(shiftLon(basemap.land, dLon), {
        style: { color: line, weight: 1.5, fillColor: token("--map-land"), fillOpacity: 1 },
        interactive: false,
      }).addTo(group);
      L.geoJSON(shiftLon(basemap.borders, dLon), {
        style: { color: line, weight: 0.75, opacity: 0.6 },
        interactive: false,
      }).addTo(group);
    }
    group.addTo(m);
    layers.current.base = group;
    // Keep the data layers above the basemap.
    layers.current.extent?.bringToFront();
    layers.current.footprint?.bringToFront();
    layers.current.hover?.bringToFront();
  }, [basemap, theme]);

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
      color: token("--border"),
      weight: 3,
      fill: false,
      interactive: false,
    }).addTo(m);

    if (subLon !== null) {
      layers.current.footprint = L.polyline(footprintRing(subLon), {
        color: token("--critical"),
        weight: 2.5,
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
        color: token("--border"),
        weight: 2,
        fillColor: token("--baseline"),
        fillOpacity: 1,
        interactive: false,
      },
    ).addTo(m);
  }, [hover, bbox, theme]);

  return (
    <BrutalCard title="Location" className="geo-card">
      <div
        ref={el}
        className="geo-map"
        // A group, not an image: Leaflet puts real zoom buttons inside, and
        // interactive controls may not nest inside a role="img".
        role="group"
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
        {basemapFailed && <li className="muted">Coastlines failed to load</li>}
      </ul>
    </BrutalCard>
  );
}
