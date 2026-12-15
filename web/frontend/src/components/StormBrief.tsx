import type { StormEvent } from "../lib/api";
import { formatLatLon } from "../lib/geo";
import { formatDuration, hoursBetween, stormAt } from "../lib/storm";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "3 May 06:00 UTC" */
function dayClock(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

type Props = {
  event: StormEvent;
  /** The time of the frame on screen. */
  timestamp: string | undefined;
};

const FIGURE_LABELS = ["Storm centre at this frame", "Max sustained wind", "Central pressure", "First fix over land"];

/**
 * The brief's own shape while the run loads: the run list already names the
 * storm, so its heading and labels are real and only the figures wait.
 */
export function StormBriefLoading({ name }: { name: string }) {
  return (
    <section className="storm storm--loading" aria-label={`Cyclone ${name}, best track`} aria-busy="true">
      <div className="storm__title">
        <h2 className="storm__name">Cyclone {name}</h2>
        <p className="storm__grade"><span className="skeleton skeleton--line" /></p>
      </div>
      <dl className="storm__figures">
        {FIGURE_LABELS.map((label) => (
          <div className="storm__figure" key={label}>
            <dt>{label}</dt>
            <dd className="storm__value"><span className="skeleton skeleton--value" /></dd>
          </div>
        ))}
      </dl>
      <div className="storm__aside">
        <p className="storm__source">
          <span className="skeleton skeleton--line" />
          <span className="skeleton skeleton--line" />
        </p>
      </div>
    </section>
  );
}

/**
 * The event a run covers, read at the frame on screen: where the storm was, how
 * strong, and how long before it came ashore. Every figure is the agency's best
 * track, placed between its 3-hourly fixes by time; the source line says so.
 */
export function StormBrief({ event, timestamp }: Props) {
  const now = stormAt(event.track, timestamp);
  const gradeCode = now?.grade ?? null;
  const grade = gradeCode ? event.grades[gradeCode] ?? gradeCode : event.peak_grade;
  const toLand = event.over_land && timestamp ? hoursBetween(timestamp, event.over_land.time) : null;

  return (
    <section className="storm" aria-label={`Cyclone ${event.name}, best track`}>
      <div className="storm__title">
        <h2 className="storm__name">Cyclone {event.name}</h2>
        <p className="storm__grade">
          {grade ? `${grade}, ` : ""}{event.basin}, {event.season}
        </p>
      </div>

      <dl className="storm__figures">
        <div className="storm__figure">
          <dt>Storm centre at this frame</dt>
          <dd className="storm__value">{now ? formatLatLon(now.lat, now.lon) : "Off the best track"}</dd>
        </div>
        <div className="storm__figure">
          <dt>Max sustained wind</dt>
          <dd className="storm__value">
            {now?.windKt != null ? <>{Math.round(now.windKt)}{" "}<span className="storm__unit">kt</span></> : "Not reported"}
          </dd>
        </div>
        <div className="storm__figure">
          <dt>Central pressure</dt>
          <dd className="storm__value">
            {now?.pressureHpa != null ? <>{Math.round(now.pressureHpa)}{" "}<span className="storm__unit">hPa</span></> : "Not reported"}
          </dd>
        </div>
        <div className="storm__figure">
          <dt>
            {event.over_land
              ? `First fix over land, ${dayClock(event.over_land.time)}`
              : "First fix over land"}
          </dt>
          <dd className="storm__value">
            {toLand == null ? "Stayed at sea" : toLand > 0 ? `In ${formatDuration(toLand)}` : "Ashore"}
          </dd>
        </div>
      </dl>

      <div className="storm__aside">
        <p className="storm__source">
          {event.agency} best track via <a href={event.source_url}>{event.source}</a>, placed
          between its 3-hourly fixes by time. Context for the frames, not model output.
        </p>
      </div>
    </section>
  );
}
