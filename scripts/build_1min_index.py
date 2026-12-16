"""Build cache/goes19_1min/index.json from the on-disk .npy files.

The 1-minute GOES-19 cache was populated by fetch_mesoscale.py, which writes
files as <cache_root>/YYYYMMDD/HHMMSS.npy. Unlike the 10-minute cache it has
no index.json, so the split and training pipeline cannot find its frames. This
script scans the directory, parses timestamps from paths, discards corrupt or
all-NaN files, and writes a standard index.json via save_index.

    python scripts/build_1min_index.py
    python scripts/build_1min_index.py --cache-root cache/goes19_1min
"""

from __future__ import annotations

import argparse
import logging
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from sattsr.data.index import FrameRef, save_index

log = logging.getLogger(__name__)


def _parse_timestamp(path: Path) -> datetime | None:
    """Parse UTC timestamp from YYYYMMDD/HHMMSS.npy path components."""
    try:
        date_str = path.parent.name   # YYYYMMDD
        time_str = path.stem          # HHMMSS
        return datetime.strptime(date_str + time_str, "%Y%m%d%H%M%S").replace(
            tzinfo=timezone.utc
        )
    except (ValueError, AttributeError):
        return None


def build_index(cache_root: Path) -> list[FrameRef]:
    refs: list[FrameRef] = []
    skipped = 0
    for npy in sorted(cache_root.rglob("*.npy")):
        ts = _parse_timestamp(npy)
        if ts is None:
            log.debug("skipping unparseable path %s", npy)
            skipped += 1
            continue
        try:
            arr = np.load(npy, mmap_mode="r")
            if not np.any(np.isfinite(arr)):
                log.debug("skipping all-NaN file %s", npy)
                skipped += 1
                continue
        except Exception as exc:
            log.debug("skipping unreadable file %s: %s", npy, exc)
            skipped += 1
            continue
        refs.append(FrameRef(ts, npy, "goes19"))
    log.info("indexed %d frames, skipped %d", len(refs), skipped)
    return sorted(refs, key=lambda r: r.timestamp)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--cache-root", default="cache/goes19_1min", type=Path,
                    help="Root of the 1-minute cache (default: cache/goes19_1min)")
    args = ap.parse_args()

    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    root = args.cache_root
    if not root.exists():
        raise SystemExit(f"cache root not found: {root}")

    refs = build_index(root)
    if not refs:
        raise SystemExit("no valid frames found — check the cache root path")

    out = save_index(refs, root / "index.json")
    print(f"wrote {len(refs)} frames to {out}")


if __name__ == "__main__":
    main()
