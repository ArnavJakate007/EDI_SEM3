import { latLonToPixel } from "../../lib/geo";
import { FANI_BBOX, FANI_TRACK, type Fix } from "./faniTrack";

// Drawn in the frame's own pixels (360 x 320), so a fix lands on the pixel that
// images it.
const W = 360, H = 320;
const place = (lat: number, lon: number) => latLonToPixel(lat, lon, W, H, FANI_BBOX);

/** When the frame under the track was scanned: the storm's place in it, between two fixes. */
const FRAME_TIME = Date.parse("2019-05-02T05:15Z");
const nextFix = FANI_TRACK.findIndex(([time]) => Date.parse(time) > FRAME_TIME);
const storm = between(FANI_TRACK[nextFix - 1], FANI_TRACK[nextFix]);

function between(a: Fix, b: Fix): { lat: number; lon: number } {
  const t0 = Date.parse(a[0]), f = (FRAME_TIME - t0) / (Date.parse(b[0]) - t0);
  return { lat: a[1] + (b[1] - a[1]) * f, lon: a[2] + (b[2] - a[2]) * f };
}

function path(points: readonly { lat: number; lon: number }[]): string {
  return points.map(({ lat, lon }, i) => {
    const { x, y } = place(lat, lon);
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join("");
}

const fixes = FANI_TRACK.map(([, lat, lon]) => ({ lat, lon }));
const WHOLE = path(fixes);
const PAST = path([...fixes.slice(0, nextFix), storm]);
const AHEAD = path([storm, ...fixes.slice(nextFix)]);
/** One dot a day, at 00 UTC, and the last fix, over land. */
const DAYS = FANI_TRACK.filter(([time], i) => time.endsWith("T00:00Z") || i === FANI_TRACK.length - 1);
const STORM = place(storm.lat, storm.lon);

/** The names at the two ends, in % of the frame so they keep the page's type size, and
 *  held inside it where the frame is narrow. */
const LABELS = [
  { text: "27 April", at: FANI_TRACK[1] },
  { text: "3 May", at: FANI_TRACK[FANI_TRACK.length - 1] },
].map(({ text, at }) => {
  const { x, y } = place(at[1], at[2]);
  return { text, left: `min(${((x / W) * 100).toFixed(2)}%, 100% - 4.25rem)`, top: `${((y / H) * 100).toFixed(2)}%` };
});

/**
 * Fani's best track over the 05:15 frame: solid up to that minute, dashed after it,
 * ringed where the storm stood. Everything but the ring sits under a mask whose one
 * stroke the orbit draws from south to north; undriven, the mask is whole.
 */
export function OrbitTrack() {
  return (
    <>
      <svg
        className="orbit__track" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label="Fani's track: from 5.5°N 89.3°E on 27 April, north-west then north through the bay, to 20.2°N 85.9°E in Odisha on 3 May."
      >
        <mask id="fani-track-drawn" className="orbit__track-mask" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <path className="orbit__track-reveal" d={WHOLE} pathLength={1} />
        </mask>
        <g mask="url(#fani-track-drawn)">
          <path className="orbit__track-halo" d={WHOLE} />
          <path className="orbit__track-line" d={PAST} />
          <path className="orbit__track-line orbit__track-line--ahead" d={AHEAD} />
          {DAYS.map(([time, lat, lon]) => {
            const { x, y } = place(lat, lon);
            return <circle key={time} className="orbit__track-day" cx={x} cy={y} r={2.6} />;
          })}
        </g>
        <circle className="orbit__track-storm" cx={STORM.x} cy={STORM.y} r={9} />
      </svg>
      {LABELS.map(({ text, left, top }) => (
        <span key={text} className="orbit__track-label" style={{ left, top }} aria-hidden="true">{text}</span>
      ))}
    </>
  );
}
