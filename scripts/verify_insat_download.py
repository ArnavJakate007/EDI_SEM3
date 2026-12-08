"""Verify every downloaded INSAT .h5 file actually opens and is readable.

`mdapi.py` (MOSDAC's own download client) counts a file as "downloaded" the moment its
path exists on disk -- see `fetch_and_download_data()`'s `download_count` logic, which
only checks `os.path.exists(file_path)`. It does not check the bytes written against
the `Content-Length` the server reported before download, and `download_data()` has a
real gap: when a stream read breaks mid-transfer, the exception is caught and logged,
but the `.part` temp file is still unconditionally renamed to the final filename a few
lines later with no size check first. A truncated download is therefore
indistinguishable from a complete one to the script's own reporting.

Confirmed on the first real pilot (2024-01-01, 44 files): 2 of 44 were silently
truncated -- one logged a `IncompleteRead` exception and still got renamed to final;
the other truncated with no error printed at all. Both had suspiciously exact
power-of-2 byte counts (16 MiB, 7 MiB), the signature of a stream cut at a buffer
boundary.

This does not patch `mdapi.py` itself (third-party/vendor script, may be overwritten
by a future official update). It is a separate, additive check: open each file with
h5py and attempt to read every dataset's data, not just its metadata -- a truncated
HDF5 file often still opens (the header and dataset *shapes* are usually written
early) but raises when an actual read touches data past the truncation point.

    python scripts/verify_insat_download.py data/raw/insat/routine

`fetch_insat_phase.py` calls this once per fetched day; with no scoping, each call
re-opens and fully reads every dataset in every file in the archive -- cost that grows
with the *whole* archive, not the one day just fetched. Confirmed to make phase 4 (53
days, archive already past 1000 files) take ~30min/day on verification alone. Pass
`--glob` to scope a call to just the files that matter for it.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import h5py
import numpy as np


def verify_file(path: Path) -> str | None:
    """Return None if `path` is a fully readable HDF5 file, else a short reason."""
    try:
        with h5py.File(path, "r") as f:
            datasets: list[str] = []
            f.visititems(lambda name, obj: datasets.append(name)
                        if isinstance(obj, h5py.Dataset) else None)
            if not datasets:
                return "opens, but contains no datasets"
            for name in datasets:
                arr = f[name]
                # Force an actual read of the data, not just the shape/dtype header --
                # a truncated file often still reports a correct-looking shape.
                if arr.size > 0:
                    _ = np.asarray(arr[(0,) * arr.ndim] if arr.ndim else arr[()])
                    _ = np.asarray(arr[...]).sum() if arr.size < 50_000_000 else None
    except OSError as exc:
        return f"will not open: {exc}"
    except Exception as exc:  # noqa: BLE001 -- any read failure means corrupt
        return f"opens but a dataset read failed: {exc}"
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("directory", type=Path, help="Directory of .h5 files to check.")
    ap.add_argument("--delete-bad", action="store_true",
                    help="Delete files that fail verification, so a re-run of the "
                         "fetch script (which skips existing files) will re-fetch "
                         "only those.")
    ap.add_argument("--glob", default="*.h5",
                    help="Glob (relative to directory) to scope which files are "
                         "checked, e.g. '*15APR2017*.h5' for one day's files only. "
                         "Default checks the whole directory.")
    args = ap.parse_args()

    files = sorted(args.directory.glob(args.glob))
    if not files:
        print(f"no .h5 files found in {args.directory}")
        return 1

    bad: list[Path] = []
    for i, path in enumerate(files, 1):
        reason = verify_file(path)
        status = "OK" if reason is None else f"BAD -- {reason}"
        print(f"[{i}/{len(files)}] {path.name}: {status}")
        if reason is not None:
            bad.append(path)

    print(f"\n{len(files) - len(bad)}/{len(files)} files verified clean")
    if bad:
        print(f"{len(bad)} file(s) failed:")
        for p in bad:
            print(f"  {p}")
        if args.delete_bad:
            for p in bad:
                p.unlink()
            print(f"\ndeleted {len(bad)} bad file(s); re-run the fetch to replace them "
                  "(it skips files that already exist, so only these will be re-fetched)")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
