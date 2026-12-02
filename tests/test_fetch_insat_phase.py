"""Regression test for the retry-logic bug in scripts/fetch_insat_phase.py.

Found 2026-12-02 while diagnosing why day 2024-08-08 stayed stuck across runs: the
first verification pass (before any retry) passes --delete-bad, but the second pass
(after the one retry) did not. A file still corrupt after the retry was correctly
reported as BAD but never removed from disk, so a later re-run of this same script
would see the file "exists" (mdapi.py only checks existence) and silently skip
re-fetching it -- permanently stuck under its final filename.
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[1]


def _load_fetch_insat_phase():
    spec = importlib.util.spec_from_file_location(
        "fetch_insat_phase", REPO_ROOT / "scripts" / "fetch_insat_phase.py"
    )
    module = importlib.util.module_from_spec(spec)
    sys.modules["fetch_insat_phase"] = module
    spec.loader.exec_module(module)
    return module


def _completed(returncode=0, stdout=""):
    class _Result:
        pass

    r = _Result()
    r.returncode = returncode
    r.stdout = stdout
    r.stderr = ""
    return r


def test_second_verify_pass_after_a_retry_also_deletes_bad_files(tmp_path):
    """The exact bug: verify2 (post-retry) must pass --delete-bad like verify1 does,
    so a file still corrupt after the retry gets removed and can be re-fetched on a
    future run, instead of being stuck forever under a filename that "exists"."""
    module = _load_fetch_insat_phase()

    config = tmp_path / "config.json"
    config.write_text(
        '{"search_parameters": {"startTime": "x", "endTime": "x"}}', encoding="utf-8"
    )
    module.CONFIG = config

    calls: list[list[str]] = []

    def fake_run(cmd, **kwargs):
        calls.append(cmd)
        if "mdapi.py" in cmd[1]:
            return _completed(0, "Logout Successful. Goodbye someone!")
        # verify_insat_download.py calls: first pass finds a bad file, second
        # (post-retry) pass still finds one bad file.
        n = sum(1 for c in calls if "verify_insat_download.py" in c[1])
        if n == 1:
            return _completed(1, "[1/1] bad.h5: BAD -- will not open: truncated")
        return _completed(1, "[1/1] bad.h5: BAD -- will not open: truncated")

    with patch.object(module.subprocess, "run", side_effect=fake_run):
        module.fetch_one_day("2024-08-08")

    verify_calls = [c for c in calls if "verify_insat_download.py" in c[1]]
    assert len(verify_calls) == 2, "expected one verify before and one after the retry"
    for verify_call in verify_calls:
        assert "--delete-bad" in verify_call, (
            f"verify call missing --delete-bad, bad file will never be removed: {verify_call}"
        )
