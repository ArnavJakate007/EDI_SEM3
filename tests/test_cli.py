from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import torch
from typer.testing import CliRunner

from sattsr.cli import app, resolve_device
from sattsr.config import ModelConfig
from sattsr.models.interpolator import build_model
from sattsr.train.checkpoint import save_checkpoint
from tests.conftest import make_goes_series

runner = CliRunner()
# Typer forces rich terminal output when GITHUB_ACTIONS is set, so in CI an option
# name like `--methods` arrives split by colour escape codes. Match on plain text.
_ANSI = re.compile(r"\x1b\[[0-9;]*m")
CFG = ModelConfig(base_channels=8, scales=[2, 1], use_raft_init=False)

CONFIG_YAML = """
data:
  sensor: goes19
  raw_root: {raw}
  cache_root: {cache}
  cadence_minutes: 30
  tolerance_minutes: 5
  grid:
    lat_min: 5.0
    lat_max: 13.0
    lon_min: 78.0
    lon_max: 86.0
    resolution_deg: 0.25
model:
  base_channels: 8
  scales: [2, 1]
  use_raft_init: false
train:
  tile_size: 32
  tile_overlap: 8
  batch_size: 2
  epochs: 1
  amp: false
  num_workers: 0
  checkpoint_dir: {ckpt}
"""


def _write_config(tmp_path: Path) -> Path:
    raw = tmp_path / "raw"
    make_goes_series(raw, 6, step_minutes=30, size=48)
    path = tmp_path / "config.yaml"
    path.write_text(
        CONFIG_YAML.format(
            raw=(tmp_path / "raw").as_posix(),
            cache=(tmp_path / "cache").as_posix(),
            ckpt=(tmp_path / "ckpt").as_posix(),
        ),
        encoding="utf-8",
    )
    return path


#: Every CLI command, exactly. Pinned as a set rather than checked by membership
#: because the failure that motivated it was an *extra* registration: a helper written
#: between `@app.command()` and `def evaluate` became a command, Typer tried to build
#: a CLI signature from a `Config` parameter, and six tests broke on an error that
#: named neither the helper nor the decorator.
EXPECTED_COMMANDS = {
    "prepare",
    "fetch-goes",
    "train",
    "finetune",
    "evaluate",
    "infer",
    "render",
    "serve",
    "prune",
}


def test_help_lists_every_command():
    result = runner.invoke(app, ["--help"])
    assert result.exit_code == 0
    for command in EXPECTED_COMMANDS:
        assert command in result.stdout


def test_no_helper_has_been_registered_as_a_command():
    registered = {
        (c.name or c.callback.__name__).replace("_", "-") for c in app.registered_commands
    }
    assert registered == EXPECTED_COMMANDS, f"unexpected: {registered ^ EXPECTED_COMMANDS}"


def test_every_command_can_build_its_own_help():
    """A command whose signature Typer cannot render breaks the whole CLI, not itself."""
    for command in sorted(EXPECTED_COMMANDS):
        result = runner.invoke(app, [command, "--help"])
        assert result.exit_code == 0, f"{command} --help failed: {result.output}"


def test_resolve_device_accepts_auto_and_explicit():
    assert resolve_device("cpu") == torch.device("cpu")
    assert resolve_device("auto").type in {"cpu", "cuda"}


def test_prepare_builds_the_cache(tmp_path):
    config = _write_config(tmp_path)
    result = runner.invoke(app, ["prepare", "--config", str(config)])
    assert result.exit_code == 0, result.output
    cached = list((tmp_path / "cache").rglob("*.npy"))
    assert len(cached) == 6
    assert np.load(cached[0]).shape == (32, 32)


def test_prepare_picks_up_raw_files_added_after_the_cache_already_exists(tmp_path):
    """The phased-fetch regression: INSAT Phase 1 cached 44 frames, Phase 1's retry
    and Phase 2 added more raw files, and a second `prepare` returned the original 44
    unchanged -- it never looked at raw again once the cache held anything.
    `_cached_refs` must re-scan raw every time and merge, not short-circuit."""
    from tests.conftest import make_goes_series

    config = _write_config(tmp_path)
    raw = tmp_path / "raw"
    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0
    first = list((tmp_path / "cache").rglob("*.npy"))
    assert len(first) == 6, "precondition: the original fixture's frame count"

    make_goes_series(raw, 9, step_minutes=30, size=48)  # 3 more frames beyond the 6
    result = runner.invoke(app, ["prepare", "--config", str(config)])
    assert result.exit_code == 0, result.output
    second = list((tmp_path / "cache").rglob("*.npy"))
    assert len(second) == 9, "the 3 new raw frames must be cached, not ignored"


def test_prepare_keeps_a_cached_frame_whose_raw_file_is_gone(tmp_path):
    """A frame some other process already deleted the raw for (e.g. a delete_raw=True
    run via the separate manifest pipeline) must not be dropped on a later `prepare`
    just because raw no longer has it."""
    config = _write_config(tmp_path)
    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0
    assert len(list((tmp_path / "cache").rglob("*.npy"))) == 6

    for p in (tmp_path / "raw").rglob("*.nc"):
        p.unlink()

    result = runner.invoke(app, ["prepare", "--config", str(config)])
    assert result.exit_code == 0, result.output
    assert len(list((tmp_path / "cache").rglob("*.npy"))) == 6, (
        "cached frames must survive even though their raw source is gone"
    )


def test_train_writes_a_checkpoint(tmp_path):
    config = _write_config(tmp_path)
    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0
    result = runner.invoke(app, ["train", "--config", str(config), "--device", "cpu"])
    assert result.exit_code == 0, result.output
    assert (tmp_path / "ckpt" / "best.pt").exists()


def test_infer_render_and_evaluate_produce_a_complete_run(tmp_path):
    config = _write_config(tmp_path)
    checkpoint = save_checkpoint(
        tmp_path / "m.pt", model=build_model(CFG), epoch=0, best_metric=0.0
    )
    run_dir = tmp_path / "runs" / "smoke"

    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0

    result = runner.invoke(
        app,
        [
            "infer",
            "--config",
            str(config),
            "--checkpoint",
            str(checkpoint),
            "--input",
            str(tmp_path / "raw"),
            "--out",
            str(run_dir),
            "--factor",
            "2",
            "--device",
            "cpu",
            "--limit",
            "3",
        ],
    )
    assert result.exit_code == 0, result.output
    assert (run_dir / "output.nc").exists()

    assert runner.invoke(app, ["render", "--run", str(run_dir)]).exit_code == 0
    assert (run_dir / "frames" / "000.png").exists()
    assert (run_dir / "animations" / "original.gif").exists()
    assert (run_dir / "animations" / "interpolated.gif").exists()

    result = runner.invoke(
        app,
        [
            "evaluate",
            "--config",
            str(config),
            "--checkpoint",
            str(checkpoint),
            "--out",
            str(run_dir / "report.json"),
            "--device",
            "cpu",
            "--limit",
            "2",
        ],
    )
    assert result.exit_code == 0, result.output
    assert (run_dir / "report.json").exists()

    # Provenance must count triplets, not rows. The first six test reports recorded
    # n_scored = 480 (160 triplets x 3 methods) against 468 available, and therefore
    # truncated = False, on runs that scored 160 of 468.
    import json

    report = json.loads((run_dir / "report.json").read_text(encoding="utf-8"))
    prov = report["config"]["provenance"]
    triplets = len({s["timestamp"] for s in report["samples"]})
    methods = len({s["method"] for s in report["samples"]})
    assert methods > 1, "precondition: rows outnumber triplets"
    assert prov["n_scored"] == triplets == 2, prov
    assert prov["n_scored"] <= prov["n_available"]
    assert prov["truncated"] is (prov["n_available"] > 2)


def test_evaluate_can_score_the_model_alone(tmp_path):
    """An ablation scores baselines once and its other arms model-only."""
    import json

    config = _write_config(tmp_path)
    checkpoint = save_checkpoint(
        tmp_path / "m.pt", model=build_model(CFG), epoch=0, best_metric=0.0
    )
    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0
    out = tmp_path / "model_only.json"
    result = runner.invoke(
        app,
        [
            "evaluate",
            "--config",
            str(config),
            "--checkpoint",
            str(checkpoint),
            "--out",
            str(out),
            "--device",
            "cpu",
            "--limit",
            "2",
            "--methods",
            "model",
        ],
    )
    assert result.exit_code == 0, result.output
    report = json.loads(out.read_text(encoding="utf-8"))
    assert {s["method"] for s in report["samples"]} == {"model"}
    assert report["config"]["provenance"]["n_scored"] == 2


def test_evaluate_can_request_tvl1_though_it_is_not_a_default_method(tmp_path):
    """TV-L1 is registered as a baseline but deliberately excluded from
    DEFAULT_METHODS. A 2026-10-26 audit found the CLI's own --methods validation
    checked against DEFAULT_METHODS rather than the full method registry, which
    would have rejected this call before it ever reached the evaluator."""
    import json

    config = _write_config(tmp_path)
    checkpoint = save_checkpoint(
        tmp_path / "m.pt", model=build_model(CFG), epoch=0, best_metric=0.0
    )
    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0
    out = tmp_path / "with_tvl1.json"
    result = runner.invoke(
        app,
        [
            "evaluate",
            "--config",
            str(config),
            "--checkpoint",
            str(checkpoint),
            "--out",
            str(out),
            "--device",
            "cpu",
            "--limit",
            "2",
            "--methods",
            "model,tvl1",
        ],
    )
    assert result.exit_code == 0, result.output
    report = json.loads(out.read_text(encoding="utf-8"))
    assert {s["method"] for s in report["samples"]} == {"model", "tvl1"}


def test_evaluate_default_methods_are_unchanged_by_adding_tvl1(tmp_path):
    """Registering tvl1 as a known method must not add it to the default set: an
    unflagged `evaluate` call must cost and score exactly what it always did."""
    from sattsr.eval.report import DEFAULT_METHODS

    assert "tvl1" not in DEFAULT_METHODS
    assert DEFAULT_METHODS == ("model", "linear", "farneback")


def test_evaluate_refuses_an_unknown_method(tmp_path):
    config = _write_config(tmp_path)
    checkpoint = save_checkpoint(
        tmp_path / "m.pt", model=build_model(CFG), epoch=0, best_metric=0.0
    )
    result = runner.invoke(
        app,
        [
            "evaluate",
            "--config",
            str(config),
            "--checkpoint",
            str(checkpoint),
            "--device",
            "cpu",
            "--methods",
            "model,optical-magic",
        ],
    )
    assert result.exit_code != 0
    assert "--methods" in _ANSI.sub("", result.output)


def test_prune_is_a_dry_run_without_yes(tmp_path):
    config = _write_config(tmp_path)
    assert runner.invoke(app, ["prepare", "--config", str(config)]).exit_code == 0
    before = len(list((tmp_path / "raw").glob("*.nc")))
    result = runner.invoke(app, ["prune", "--config", str(config)])
    assert result.exit_code == 0, result.output
    assert "would remove" in result.output
    assert len(list((tmp_path / "raw").glob("*.nc"))) == before


def test_missing_config_fails_cleanly(tmp_path):
    result = runner.invoke(app, ["prepare", "--config", str(tmp_path / "nope.yaml")])
    assert result.exit_code != 0
