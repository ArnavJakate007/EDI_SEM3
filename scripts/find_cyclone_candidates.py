"""Find real cyclone days to fetch for INSAT, from IBTrACS -- not a hand-picked list.

The 50-day INSAT-3DR archive has zero cyclonic-dominant days
(`scripts/insat_category_census.py`), and no amount of resplitting the existing archive
can fix that -- only fetching days a real cyclone was actually over the project's grid
can. Hand-picking a handful of storms from news search doesn't scale and doesn't leave
a record of why those days and not others. This instead reads IBTrACS (the WMO-backed
best-track archive, NOAA NCEI), the same systematic source meteorology research uses,
and mechanically answers "which days did a named system sit inside this project's grid,
during years INSAT-3DR could have observed it."

Source data: NOAA NCEI IBTrACS v04r01, North Indian Ocean basin
(https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv),
~62,000 track points back to 1842; this script only uses `--since` onward.

    python scripts/find_cyclone_candidates.py \
        --since 2017-01-01 --out experiments/cyclone_candidates.json
"""

from __future__ import annotations

import argparse
import csv
import json
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

IBTRACS_URL = (
    "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-"
    "stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv"
)
# Matches configs/insat*.yaml's data.grid exactly -- a storm outside this box never
# appears in a triplet this project's model could be scored on.
LAT_MIN, LAT_MAX = -10.0, 40.0
LON_MIN, LON_MAX = 60.0, 110.0
#: INSAT-3DR launched 2016-09-08; allow a settling-in quarter before trusting its data.
DEFAULT_SINCE = date(2017, 1, 1)


def _float(s: str) -> float | None:
    s = s.strip()
    return float(s) if s else None


def load_track_points(csv_path: Path, since: date) -> list[dict]:
    with csv_path.open(encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader)
        next(reader)  # units row
        idx = {name: i for i, name in enumerate(header)}
        points = []
        for row in reader:
            iso = row[idx["ISO_TIME"]].strip()
            if not iso:
                continue
            ts = datetime.strptime(iso, "%Y-%m-%d %H:%M:%S")
            if ts.date() < since:
                continue
            lat, lon = _float(row[idx["LAT"]]), _float(row[idx["LON"]])
            if lat is None or lon is None:
                continue
            if not (LAT_MIN <= lat <= LAT_MAX and LON_MIN <= lon <= LON_MAX):
                continue
            wind = _float(row[idx["NEWDELHI_WIND"]]) or _float(row[idx["USA_WIND"]])
            points.append(
                {
                    "sid": row[idx["SID"]],
                    "name": row[idx["NAME"]].strip() or "UNNAMED",
                    "season": row[idx["SEASON"]].strip(),
                    "timestamp": ts.isoformat(),
                    "day": ts.date().isoformat(),
                    "lat": lat,
                    "lon": lon,
                    "wind_kt": wind,
                }
            )
        return points


def group_by_storm(points: list[dict]) -> list[dict]:
    by_sid: dict[str, list[dict]] = defaultdict(list)
    for p in points:
        by_sid[p["sid"]].append(p)

    storms = []
    for sid, pts in by_sid.items():
        pts.sort(key=lambda p: p["timestamp"])
        days = sorted({p["day"] for p in pts})
        winds = [p["wind_kt"] for p in pts if p["wind_kt"] is not None]
        storms.append(
            {
                "sid": sid,
                "name": pts[0]["name"],
                "season": pts[0]["season"],
                "days_in_grid": days,
                "n_days_in_grid": len(days),
                "peak_wind_kt": max(winds) if winds else None,
                "first_in_grid": pts[0]["timestamp"],
                "last_in_grid": pts[-1]["timestamp"],
            }
        )
    storms.sort(key=lambda s: s["first_in_grid"])
    return storms


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--csv",
        type=Path,
        default=Path("experiments/_ibtracs_ni.csv"),
        help="Local IBTrACS NI-basin CSV (download via curl if missing).",
    )
    ap.add_argument(
        "--since",
        type=date.fromisoformat,
        default=DEFAULT_SINCE,
        help="Earliest track date to consider (ISO date); default is "
        "shortly after INSAT-3DR's 2016-09-08 launch.",
    )
    ap.add_argument(
        "--out",
        type=Path,
        default=Path("experiments/cyclone_candidates.json"),
        help="Where to write the candidate storm/day list.",
    )
    args = ap.parse_args()

    if not args.csv.exists():
        raise SystemExit(
            f"{args.csv} not found -- fetch it first:\n  curl -sL -o {args.csv} {IBTRACS_URL}"
        )

    points = load_track_points(args.csv, args.since)
    storms = group_by_storm(points)

    print(
        f"{len(storms)} storms crossed the project grid "
        f"(lat {LAT_MIN}-{LAT_MAX}, lon {LON_MIN}-{LON_MAX}) since {args.since}:"
    )
    for s in storms:
        print(
            f"  {s['season']} {s['name']:12s} {s['n_days_in_grid']:2d} day(s) in grid, "
            f"peak {s['peak_wind_kt']} kt, {s['days_in_grid'][0]} to {s['days_in_grid'][-1]}"
        )

    payload = {
        "source": IBTRACS_URL,
        "grid": {"lat_min": LAT_MIN, "lat_max": LAT_MAX, "lon_min": LON_MIN, "lon_max": LON_MAX},
        "since": args.since.isoformat(),
        "n_storms": len(storms),
        "storms": storms,
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\nwritten to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
