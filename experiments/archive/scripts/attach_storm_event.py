#!/usr/bin/env python
"""Attach a named storm's best track to a run, so the dashboard can show the event.

A run of a cyclone day is just frames until something says which storm it is and
where that storm was. This reads the storm's track from IBTrACS (the WMO-backed
best-track archive, NOAA NCEI -- the same CSV scripts/find_cyclone_candidates.py
reads) and writes it into the run's manifest as `event`. Nothing here is typed in
by hand: the name, grade, winds, pressures, positions and the first fix over land
are all columns of the archive. The dashboard interpolates between the 3-hourly
fixes to place the storm centre on each frame and says that it does.

    python scripts/attach_storm_event.py --run runs/insat-cyclone-fani --sid 2019116N02090
"""

from __future__ import annotations

import argparse
import csv
import sys
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "src"))

from sattsr.infer.pipeline import read_manifest, write_manifest  # noqa: E402

IBTRACS_URL = (
    "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-"
    "stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv"
)

#: IMD's own classification, as IBTrACS carries it in NEWDELHI_GRADE.
IMD_GRADES = {
    "D": "Depression",
    "DD": "Deep depression",
    "CS": "Cyclonic storm",
    "SCS": "Severe cyclonic storm",
    "VSCS": "Very severe cyclonic storm",
    "ESCS": "Extremely severe cyclonic storm",
    "SUCS": "Super cyclonic storm",
}

#: IBTrACS SUBBASIN codes for the North Indian basin.
SUBBASINS = {"BB": "Bay of Bengal", "AS": "Arabian Sea"}


def _num(value: str) -> float | None:
    value = value.strip()
    return float(value) if value else None


def read_track(csv_path: Path, sid: str) -> tuple[dict, list[dict]]:
    """The storm's identity and every one of its fixes, in time order."""
    with csv_path.open(encoding="utf-8") as f:
        reader = csv.reader(f)
        header = next(reader)
        next(reader)  # units row
        col = {name: i for i, name in enumerate(header)}
        rows = [row for row in reader if row[col["SID"]] == sid]
    if not rows:
        raise SystemExit(f"no fixes for storm {sid} in {csv_path}")

    first = rows[0]
    identity = {
        "name": first[col["NAME"]].strip().title(),
        "season": first[col["SEASON"]].strip(),
        "subbasin": first[col["SUBBASIN"]].strip(),
    }
    fixes = []
    for row in rows:
        grade = row[col["NEWDELHI_GRADE"]].strip().upper() or None
        fixes.append(
            {
                "time": datetime.strptime(row[col["ISO_TIME"]].strip(), "%Y-%m-%d %H:%M:%S")
                .replace(tzinfo=UTC)
                .isoformat(),
                "lat": float(row[col["LAT"]]),
                "lon": float(row[col["LON"]]),
                "wind_kt": _num(row[col["NEWDELHI_WIND"]]),
                "pressure_hpa": _num(row[col["NEWDELHI_PRES"]]),
                "grade": grade,
                "dist2land_km": _num(row[col["DIST2LAND"]]),
            }
        )
    fixes.sort(key=lambda fix: fix["time"])
    return identity, fixes


def build_event(sid: str, identity: dict, fixes: list[dict], run_start: str) -> dict:
    """The manifest's `event`: who the storm was, and its whole track."""
    winds = [fix["wind_kt"] for fix in fixes if fix["wind_kt"] is not None]
    peak = max(winds) if winds else None
    peak_grade = next(
        (fix["grade"] for fix in fixes if fix["wind_kt"] == peak and fix["grade"]), None
    )
    # The first fix over land after the run begins: the archive's own answer to
    # "when did it come ashore", to 3-hour resolution, with no landfall typed in.
    over_land = next(
        (
            {"time": fix["time"], "lat": fix["lat"], "lon": fix["lon"]}
            for fix in fixes
            if fix["time"] >= run_start and fix["dist2land_km"] == 0
        ),
        None,
    )
    return {
        "kind": "cyclone",
        "name": identity["name"],
        "sid": sid,
        "season": identity["season"],
        "basin": SUBBASINS.get(identity["subbasin"], identity["subbasin"] or "North Indian Ocean"),
        "agency": "IMD (RSMC New Delhi)",
        "peak_wind_kt": peak,
        "peak_grade": IMD_GRADES.get(peak_grade or "", peak_grade),
        "over_land": over_land,
        "grades": {code: label for code, label in IMD_GRADES.items()},
        "source": "IBTrACS v04r01, NOAA NCEI",
        "source_url": IBTRACS_URL,
        "track": fixes,
    }


def main(argv: list[str] | None = None) -> None:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--run", type=Path, required=True, help="Run directory with manifest.json.")
    ap.add_argument("--sid", required=True, help="IBTrACS storm id, e.g. 2019116N02090.")
    ap.add_argument(
        "--csv",
        type=Path,
        default=REPO_ROOT / "experiments" / "_ibtracs_ni.csv",
        help="IBTrACS North Indian CSV (fetched by find_cyclone_candidates.py).",
    )
    args = ap.parse_args(argv)

    manifest = read_manifest(args.run)
    if not manifest.frames:
        raise SystemExit(f"{args.run} has no frames")
    run_start = manifest.frames[0]["timestamp"]

    identity, fixes = read_track(args.csv, args.sid)
    event = build_event(args.sid, identity, fixes, run_start)
    write_manifest(args.run, replace(manifest, event=event))
    print(
        f"{event['name']} ({event['sid']}): {len(fixes)} fixes, peak {event['peak_wind_kt']} kt"
        f", first fix over land {event['over_land']['time'] if event['over_land'] else 'none'}"
    )


if __name__ == "__main__":
    main()
