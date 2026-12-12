import { describe, expect, test } from "vitest";
import type { StormFix } from "./api";
import { formatDuration, hoursBetween, stormAt } from "./storm";

// Fani's IBTrACS fixes for 2 May 2019, 03:00 and 06:00 UTC (IMD values).
const track: StormFix[] = [
  { time: "2019-05-02T03:00:00+00:00", lat: 16.2, lon: 84.7, wind_kt: 105, pressure_hpa: 945, grade: "ESCS", dist2land_km: 223 },
  { time: "2019-05-02T06:00:00+00:00", lat: 16.8, lon: 84.8, wind_kt: 110, pressure_hpa: 940, grade: "ESCS", dist2land_km: 183 },
];

describe("stormAt", () => {
  test("a fix's own time returns the fix", () => {
    expect(stormAt(track, "2019-05-02T03:00:00+00:00")).toEqual({
      lat: 16.2, lon: 84.7, windKt: 105, pressureHpa: 945, grade: "ESCS",
    });
  });

  test("between fixes, position and intensity move in proportion to time", () => {
    const s = stormAt(track, "2019-05-02T05:15:00+00:00");
    expect(s?.lat).toBeCloseTo(16.65, 6);
    expect(s?.lon).toBeCloseTo(84.775, 6);
    expect(s?.windKt).toBeCloseTo(108.75, 6);
    expect(s?.pressureHpa).toBeCloseTo(941.25, 6);
  });

  test("off either end of the track there is no storm to place", () => {
    expect(stormAt(track, "2019-05-02T02:59:00+00:00")).toBeNull();
    expect(stormAt(track, "2019-05-02T06:01:00+00:00")).toBeNull();
    expect(stormAt(track, undefined)).toBeNull();
    expect(stormAt([], "2019-05-02T04:00:00+00:00")).toBeNull();
  });

  test("a missing value on either side stays missing, never guessed", () => {
    const gap = [{ ...track[0], wind_kt: null }, track[1]];
    expect(stormAt(gap, "2019-05-02T04:30:00+00:00")?.windKt).toBeNull();
  });
});

describe("durations", () => {
  test("hours are signed by direction", () => {
    expect(hoursBetween("2019-05-02T05:15:00Z", "2019-05-03T06:00:00Z")).toBeCloseTo(24.75, 6);
    expect(hoursBetween("2019-05-03T06:00:00Z", "2019-05-02T06:00:00Z")).toBe(-24);
  });

  test("formatted to whole minutes", () => {
    expect(formatDuration(24.75)).toBe("24 h 45 min");
    expect(formatDuration(3)).toBe("3 h");
    expect(formatDuration(0.5)).toBe("30 min");
    expect(formatDuration(-2)).toBe("0 min");
  });
});
