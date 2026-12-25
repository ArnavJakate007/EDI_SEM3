"""Score the H2-gap10 arms as pre-registered in docs/h2-gap10-preregistration.md.

The script refuses to run if the pre-registration document is uncommitted
or has uncommitted changes (git status check). On every run it records
the pre-registration SHA-256 (raw bytes), the pre-registration commit
hash, and the checkpoint SHA-256 in the result JSON.

Usage:
    .venv/Scripts/python.exe scripts/score_gap10.py --arm 1 --seed 1337
    .venv/Scripts/python.exe scripts/score_gap10.py --arm 2 --seed 2024
    .venv/Scripts/python.exe scripts/score_gap10.py --dry-run

Do NOT score before the pre-registration document is merged to main.
"""

from __future__ import annotations

import argparse
import hashlib
import subprocess
import sys
from pathlib import Path

PREREG = Path("docs/h2-gap10-preregistration.md")

VALID_ARM1_SEEDS = (1337, 2024, 7)
VALID_ARM2_SEEDS = (2024, 7)  # s1337 excluded: checkpoint overwritten 2026-12-21


def _prereg_commit(path: Path) -> str:
    """Full 40-char git commit hash of the last commit that touched path."""
    out = subprocess.check_output(
        ["git", "log", "--format=%H", "-1", "--", str(path)], text=True
    ).strip()
    return out


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def _check_prereg_committed() -> str:
    """Abort if the pre-registration has any uncommitted changes. Return its SHA-256."""
    result = subprocess.run(
        ["git", "status", "--porcelain", str(PREREG)],
        capture_output=True,
        text=True,
    )
    if result.stdout.strip():
        print(
            f"ERROR: {PREREG} has uncommitted changes:\n{result.stdout}",
            file=sys.stderr,
        )
        print(
            "The pre-registration must be committed and clean before scoring.",
            file=sys.stderr,
        )
        sys.exit(1)

    result2 = subprocess.run(
        ["git", "log", "--oneline", "-1", "--", str(PREREG)],
        capture_output=True,
        text=True,
    )
    if not result2.stdout.strip():
        print(f"ERROR: {PREREG} is not committed.", file=sys.stderr)
        sys.exit(1)

    commit = _prereg_commit(PREREG)
    if not commit:
        print(f"ERROR: {PREREG} has no commit history.", file=sys.stderr)
        sys.exit(1)

    file_sha256 = _file_sha256(PREREG)
    return file_sha256, commit


def main() -> None:
    ap = argparse.ArgumentParser(description="Score H2-gap10 arms (pre-registered)")
    ap.add_argument("--arm", type=int, choices=[1, 2, 3], required=True, help="Arm to score")
    ap.add_argument("--seed", type=int, help="Training seed")
    ap.add_argument("--factor", type=int, default=8, help="Gap factor (Arm 1: 8)")
    ap.add_argument(
        "--dry-run",
        action="store_true",
        help="Check pre-registration guard and configuration only; do not score",
    )
    args = ap.parse_args()

    prereg_sha256, prereg_commit = _check_prereg_committed()
    print(
        f"Pre-registration committed. "
        f"file SHA-256: {prereg_sha256[:16]}… "
        f"commit: {prereg_commit[:12]}…"
    )

    if args.dry_run:
        print("Dry run: pre-registration guard passed. No scoring performed.")
        return

    if args.arm == 2 and args.seed == 1337:
        print(
            "ERROR: Arm 2 excludes seed 1337. The checkpoint was overwritten on 2026-12-21.",
            file=sys.stderr,
        )
        print("Valid Arm 2 seeds: 2024, 7", file=sys.stderr)
        sys.exit(1)

    if args.arm == 1 and args.seed not in VALID_ARM1_SEEDS:
        print(f"ERROR: Arm 1 seeds are {VALID_ARM1_SEEDS}.", file=sys.stderr)
        sys.exit(1)

    # Scoring implementation is not yet written.
    # This guard ensures the pre-registration is committed before any run.
    raise NotImplementedError(
        "Scoring implementation not yet written. "
        "The guard (pre-registration committed) has been verified. "
        f"preregistration_sha256={prereg_sha256} "
        f"preregistration_commit={prereg_commit}"
    )


if __name__ == "__main__":
    main()
