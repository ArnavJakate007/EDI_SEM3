#!/usr/bin/env python
"""Download GOES-19 operational Derived Motion Winds (ABI-L2-DMW) for a time window.

These are the winds NOAA itself derives from consecutive ABI frames, published in
the same open bucket as the imagery -- no account, no key. They are the reference
the interpolated frames are judged against: not "does the frame look right" but
"does it yield the winds a real observation would".

    python scripts/fetch_dmw.py --start 2025-01-05T00:00 --end 2025-01-05T04:00 \
        --out data/dmw/goes19 --channel C14

Channel C14 (11.2 um) is the closest infrared band to the C13 (10.3 um) imagery
this project interpolates, so both track the same cloud features.
"""

from __future__ import annotations

import argparse
import logging
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT / "src") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "src"))

log = logging.getLogger("fetch_dmw")

BUCKET = "noaa-goes19"
#: Full-disk derived motion winds. The C (CONUS) and M (mesoscale) variants exist
#: too, but the imagery here is full disk.
PRODUCT = "ABI-L2-DMWF"


def hour_prefixes(start: datetime, end: datetime) -> list[str]:
    """S3 prefixes covering [start, end], one per hour, in the bucket's layout."""
    out: list[str] = []
    cursor = start.replace(minute=0, second=0, microsecond=0)
    while cursor <= end:
        out.append(f"{BUCKET}/{PRODUCT}/{cursor:%Y}/{cursor.timetuple().tm_yday:03d}/{cursor:%H}")
        cursor += timedelta(hours=1)
    return out


def download(start: datetime, end: datetime, out_dir: Path, channel: str) -> list[Path]:
    """Fetch every DMW granule for `channel` in the window. Returns local paths."""
    import s3fs

    fs = s3fs.S3FileSystem(anon=True)
    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []

    for prefix in hour_prefixes(start, end):
        try:
            keys = fs.ls(prefix)
        except FileNotFoundError:
            log.warning("no such prefix: %s", prefix)
            continue
        for key in keys:
            name = key.split("/")[-1]
            if f"-M6{channel}_" not in name and f"M6C{channel.lstrip('C')}_" not in name:
                continue
            dest = out_dir / name
            if dest.exists():
                log.info("have %s", name)
                written.append(dest)
                continue
            log.info("get %s", name)
            fs.get(key, str(dest))
            written.append(dest)
    return written


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--start", required=True, help="UTC start, e.g. 2025-01-05T00:00")
    parser.add_argument("--end", required=True, help="UTC end, inclusive")
    parser.add_argument("--out", type=Path, default=Path("data/dmw/goes19"),
                        help="Directory the granules are written to.")
    parser.add_argument("--channel", default="C14",
                        help="ABI band (default C14, 11.2 um: closest to the C13 imagery)")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    args = parse_args(argv)
    start = datetime.fromisoformat(args.start).replace(tzinfo=timezone.utc)
    end = datetime.fromisoformat(args.end).replace(tzinfo=timezone.utc)
    files = download(start, end, args.out, args.channel)
    log.info("%d granule(s) in %s", len(files), args.out)
    return 0 if files else 1


if __name__ == "__main__":
    raise SystemExit(main())
