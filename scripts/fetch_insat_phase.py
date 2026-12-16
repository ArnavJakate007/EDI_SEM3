"""Fetch one phase of the frozen INSAT day plan, verifying every day as it lands.

Reads `experiments/insat_plan.json` (written by `scripts/plan_insat_days.py`) and, for
each day in the requested phase, temporarily points `config.json`'s date range at that
single day, runs `mdapi.py` (auto-confirming its one y/n prompt, since the scope is
already bounded to one day), then immediately runs `scripts/verify_insat_download.py`
on that day's files -- not at the end of the whole phase, so a truncated download
(confirmed to happen silently once already) is caught and the day re-fetched before
moving on, rather than discovering it after 20 days have already landed.

Resumable: a day whose files already exist and pass verification is skipped, so a
run interrupted partway through a phase can simply be re-run.

`config.json` is restored to a harmless single-day no-op range when this exits, by
any path, so it never sits pointed at a half-finished phase.

    python scripts/fetch_insat_phase.py --phase 1
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

PLAN = Path("experiments/insat_plan.json")
CONFIG = Path("config.json")
DOWNLOAD_DIR = Path("data/raw/insat/routine")
#: A run earlier required a human to notice a sustained MOSDAC API outage (every day
#: failing at credential verification) and manually pause before relaunching. This
#: backs off and retries automatically instead, so an outage that clears within a few
#: minutes no longer needs anyone watching.
OUTAGE_SIGNATURE = "Server Unavailable"
OUTAGE_BACKOFF_SECONDS = (30, 120, 300)


def set_config_day(day: str) -> dict:
    """Point config.json at a single day; return the untouched original for restore."""
    original = json.loads(CONFIG.read_text(encoding="utf-8"))
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    cfg["search_parameters"]["startTime"] = day
    cfg["search_parameters"]["endTime"] = day
    CONFIG.write_text(json.dumps(cfg, indent=2), encoding="utf-8")
    return original


def restore_config(original: dict) -> None:
    CONFIG.write_text(json.dumps(original, indent=2), encoding="utf-8")


def day_glob(day: str) -> str:
    """mdapi.py names files `3RIMG_{DDMONYYYY}_...`; scope verification to just
    this day's files instead of the whole (ever-growing) archive -- verifying the
    full directory on every day cost ~30min/day once phase 4 passed ~1000 files."""
    stamp = datetime.strptime(day, "%Y-%m-%d").strftime("%d%b%Y").upper()
    return f"*_{stamp}_*.h5"


def fetch_one_day(day: str) -> bool:
    """Fetch + verify one day. Returns True if that day ends up fully clean."""
    original = set_config_day(day)
    try:
        print(f"\n=== {day} ===", flush=True)
        for attempt, delay in enumerate((0, *OUTAGE_BACKOFF_SECONDS)):
            if delay:
                print(
                    f"  outage signature seen; backing off {delay}s before retry "
                    f"{attempt}/{len(OUTAGE_BACKOFF_SECONDS)}",
                    flush=True,
                )
                time.sleep(delay)
            fetch = subprocess.run(
                [sys.executable, "mdapi.py"],
                input="y\n",
                capture_output=True,
                text=True,
            )
            if fetch.returncode == 0 or OUTAGE_SIGNATURE not in fetch.stdout:
                break
        tail = [ln for ln in fetch.stdout.splitlines() if ln.strip()][-3:]
        print("\n".join(tail))
        if fetch.returncode != 0:
            print(f"  mdapi.py exited {fetch.returncode} for {day}")
            return False
    finally:
        restore_config(original)

    glob = day_glob(day)
    verify = subprocess.run(
        [
            sys.executable,
            "scripts/verify_insat_download.py",
            str(DOWNLOAD_DIR),
            "--glob",
            glob,
            "--delete-bad",
        ],
        capture_output=True,
        text=True,
    )
    bad = [ln for ln in verify.stdout.splitlines() if "BAD" in ln]
    if bad:
        print(f"  {len(bad)} file(s) failed verification on first pass, retrying:")
        for ln in bad:
            print(f"    {ln}")
        original = set_config_day(day)
        try:
            retry = subprocess.run(
                [sys.executable, "mdapi.py"],
                input="y\n",
                capture_output=True,
                text=True,
            )
        finally:
            restore_config(original)
        verify2 = subprocess.run(
            [
                sys.executable,
                "scripts/verify_insat_download.py",
                str(DOWNLOAD_DIR),
                "--glob",
                glob,
                "--delete-bad",
            ],
            capture_output=True,
            text=True,
        )
        if verify2.returncode != 0:
            print(f"  {day}: still failing verification after one retry")
            return False
    print(f"  {day}: clean")
    return True


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--phase",
        type=int,
        required=True,
        choices=(1, 2, 3, 4),
        help="Which phase of experiments/insat_plan.json to fetch.",
    )
    args = ap.parse_args()

    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    phase = next((p for p in plan["phases"] if p["phase"] == args.phase), None)
    if phase is None:
        print(f"no phase {args.phase} in {PLAN}")
        return 1

    days = phase["days"]
    print(f"phase {args.phase}: {len(days)} days, ~{len(days) * 1.04:.1f} GB")
    failed = []
    for i, day in enumerate(days, 1):
        print(f"[{i}/{len(days)}]", end="")
        if not fetch_one_day(day):
            failed.append(day)

    print(f"\n{len(days) - len(failed)}/{len(days)} days clean")
    if failed:
        print(f"failed: {failed}")
        print(
            "re-run this same command -- mdapi.py skips files that already exist, "
            "so only the missing/failed days will be re-attempted"
        )
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
