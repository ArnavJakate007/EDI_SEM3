"""The H1' evaluator scores exactly the pre-registered triplets, and never early.

Two things decide what a replication measures before any model runs: which triplets
are formed from a day's one-minute frames, and whether the run is allowed to happen at
all while test days are still downloading. Both are pinned here.
"""

from __future__ import annotations

import importlib.util
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sattsr.data.index import FrameRef

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "evaluate_h1prime.py"
DAY0 = datetime(2025, 8, 11, 8, 0, 25, tzinfo=UTC)


def _mod():
    spec = importlib.util.spec_from_file_location("evaluate_h1prime", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _day(n: int = 61, jitter=(0, 3, -2, 1, 0, -3)):
    """One-minute frames with the few seconds of jitter real mesoscale granules show."""
    return [
        FrameRef(
            DAY0 + timedelta(seconds=60 * i + jitter[i % len(jitter)]), Path(f"{i}.npy"), "goes19"
        )
        for i in range(n)
    ]


def test_triplets_start_on_every_tenth_frame():
    refs = _day()
    trips = _mod().grid_triplets(refs)
    starts = [refs.index(t.t0) for t in trips]
    assert starts == list(range(0, len(starts) * 10, 10))


def test_each_triplet_is_the_ten_minute_task():
    for t in _mod().grid_triplets(_day()):
        gap1 = (t.t1.timestamp - t.t0.timestamp).total_seconds() / 60
        gap2 = (t.t2.timestamp - t.t0.timestamp).total_seconds() / 60
        assert abs(gap1 - 10) <= 1 and abs(gap2 - 20) <= 1
        assert 0.45 < t.t < 0.55


def test_consecutive_triplets_are_not_near_duplicates():
    trips = _mod().grid_triplets(_day())
    starts = [t.t0.timestamp for t in trips]
    assert all((b - a) >= timedelta(minutes=9) for a, b in zip(starts, starts[1:]))


def test_a_day_too_short_for_a_twenty_minute_span_yields_nothing():
    assert _mod().grid_triplets(_day(n=15)) == []


def test_settled_sorts_days_into_present_failed_and_pending(tmp_path):
    mod = _mod()
    cache, log = tmp_path / "cache", tmp_path / "log.jsonl"
    (cache / "20250528").mkdir(parents=True)
    (cache / "20250528" / "segment.json").write_text("{}")
    (cache / "20250605").mkdir(parents=True)  # no sidecar: still being written
    log.write_text(json.dumps({"day": "2025-06-27", "status": mod.NO_DATA}) + "\n")
    present, failed, pending = mod.settled(
        ["2025-05-28", "2025-06-05", "2025-06-27", "2025-07-05"], cache, log
    )
    assert present == ["2025-05-28"]
    assert failed == ["2025-06-27"]
    assert pending == ["2025-06-05", "2025-07-05"]


def test_a_partial_directory_does_not_count_as_fetched(tmp_path):
    mod = _mod()
    cache = tmp_path / "cache"
    (cache / "20250528.partial").mkdir(parents=True)
    _, _, pending = mod.settled(["2025-05-28"], cache, tmp_path / "none.jsonl")
    assert pending == ["2025-05-28"]


def test_a_network_failure_leaves_a_test_day_pending_not_missing(tmp_path):
    """A laptop waking from sleep drops connections mid-transfer. That must not delete a
    frozen test day from the pre-registered test."""
    mod = _mod()
    log = tmp_path / "log.jsonl"
    log.write_text(
        json.dumps({"day": "2026-10-16", "status": "FAILED ClientConnectorError: host unreachable"})
        + "\n"
    )
    present, failed, pending = mod.settled(["2026-10-16"], tmp_path / "cache", log)
    assert (present, failed, pending) == ([], [], ["2026-10-16"])


def test_the_latest_record_decides(tmp_path):
    """A transient failure followed by a genuine no-data outcome is settled; the reverse
    order -- no data, then a crash on retry -- stays pending until retried again."""
    mod = _mod()
    log = tmp_path / "log.jsonl"
    log.write_text(
        "\n".join(
            json.dumps(r)
            for r in (
                {"day": "2026-01-01", "status": "FAILED TimeoutError: read"},
                {"day": "2026-01-01", "status": mod.NO_DATA},
                {"day": "2026-02-02", "status": mod.NO_DATA},
                {"day": "2026-02-02", "status": "FAILED OSError: short transfer"},
            )
        )
        + "\n"
    )
    _, failed, pending = mod.settled(["2026-01-01", "2026-02-02"], tmp_path / "cache", log)
    assert failed == ["2026-01-01"] and pending == ["2026-02-02"]
