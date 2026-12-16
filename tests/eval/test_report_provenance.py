"""A reported number must carry what it needs to be read and to be traced.

The evaluation leak was undetectable from a report: nothing in one recorded which
frames had been scored, so an inflated figure and an honest one looked identical on
disk. These tests pin the fields that make the difference visible.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sattsr.eval.events import EventCategory
from sattsr.eval.report import (
    METRIC_DEFINITIONS,
    METRIC_KEYS,
    CoolingBand,
    SampleResult,
    write_report,
)


def _results():
    stamp = datetime(2025, 4, 1, tzinfo=UTC)
    return [
        SampleResult(
            stamp,
            EventCategory.STRATIFORM,
            method,
            {"psnr": value, "rmse": 1.5, "mae": 1.1},
            CoolingBand.STEADY,
        )
        for method, value in (("model", 40.5), ("farneback", 40.0), ("linear", 35.0))
    ]


def test_every_reported_metric_is_defined():
    """A key with no unit and no direction cannot be read off a report."""
    assert set(METRIC_DEFINITIONS) == set(METRIC_KEYS)
    for key, spec in METRIC_DEFINITIONS.items():
        assert spec["better"] in ("higher", "lower"), key
        assert spec["unit"] and spec["definition"], key


def test_psnr_definition_names_its_data_range():
    """PSNR against a different range is a different number, not a worse one."""
    assert "data_range" in METRIC_DEFINITIONS["psnr"]["definition"]


def test_the_report_carries_the_definitions_and_the_provenance(tmp_path):
    out = tmp_path / "run" / "report.json"
    report = write_report(
        out,
        _results(),
        run_id="run",
        config_summary={"sensor": "goes19", "provenance": {"split": "test"}},
    )
    assert report["metric_definitions"] == METRIC_DEFINITIONS
    assert report["config"]["provenance"]["split"] == "test"
    assert out.exists()
