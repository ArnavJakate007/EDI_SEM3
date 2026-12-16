"""Gap-width curriculum: train on short gaps first, widen as training proceeds.

The 20 -> 10 minute target sits at the worst point on two curves at once -- error is
largest at the midpoint, and grows with the width of the gap. VFIMamba's curriculum
ablation is the direct remedy and the clearest evidence in the VFI literature that
in-distribution PSNR says nothing about large-motion behaviour: progressive
motion-difficulty training bought +2.02 dB on X-TEST-2K while Vimeo90K moved 36.13 ->
36.12, and transferred as +0.30 dB to a RIFE-lineage model.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np

from sattsr.config import NormalizationConfig
from sattsr.data.dataset import TripletDataset
from sattsr.data.index import FrameRef
from sattsr.data.triplets import build_triplets_multi, curriculum_spans

NORM = NormalizationConfig(bt_min=180.0, bt_max=330.0)


def _refs(n: int = 24, every: int = 10, tmp_path: Path | None = None) -> list[FrameRef]:
    t0 = datetime(2026, 9, 4, 0, 0, tzinfo=UTC)
    out = []
    for i in range(n):
        path = Path("unused.npy") if tmp_path is None else tmp_path / f"c{i}.npy"
        if tmp_path is not None:
            rng = np.random.default_rng(i)
            np.save(path, (250.0 + 20.0 * rng.random((96, 96))).astype(np.float32))
        out.append(FrameRef(t0 + timedelta(minutes=every * i), path, "goes19"))
    return out


def test_multi_gap_builder_produces_triplets_at_every_requested_step():
    refs = _refs(n=24)
    steps = [timedelta(minutes=10), timedelta(minutes=20), timedelta(minutes=30)]
    triplets = build_triplets_multi(refs, steps=steps, tolerance=timedelta(minutes=2))
    spans = {t.span for t in triplets}
    assert spans == {timedelta(minutes=20), timedelta(minutes=40), timedelta(minutes=60)}


def test_multi_gap_builder_does_not_duplicate_triplets():
    refs = _refs(n=24)
    steps = [timedelta(minutes=10), timedelta(minutes=10)]
    triplets = build_triplets_multi(refs, steps=steps, tolerance=timedelta(minutes=2))
    assert len(triplets) == len(
        {(t.t0.timestamp, t.t1.timestamp, t.t2.timestamp) for t in triplets}
    )


def test_curriculum_starts_narrow_and_ends_with_every_span():
    spans = [timedelta(minutes=20), timedelta(minutes=40), timedelta(minutes=60)]
    first = curriculum_spans(epoch=0, epochs=30, spans=spans)
    last = curriculum_spans(epoch=29, epochs=30, spans=spans)
    assert first == [timedelta(minutes=20)]
    assert last == spans


def test_curriculum_widens_monotonically():
    spans = [timedelta(minutes=20), timedelta(minutes=40), timedelta(minutes=60)]
    sizes = [len(curriculum_spans(epoch=e, epochs=30, spans=spans)) for e in range(30)]
    assert sizes == sorted(sizes), f"curriculum narrowed at some point: {sizes}"
    assert sizes[0] == 1 and sizes[-1] == 3


def test_curriculum_handles_a_single_span():
    spans = [timedelta(minutes=20)]
    assert curriculum_spans(epoch=0, epochs=10, spans=spans) == spans
    assert curriculum_spans(epoch=9, epochs=10, spans=spans) == spans


def test_dataset_exposes_only_the_active_spans(tmp_path):
    refs = _refs(n=24, tmp_path=tmp_path)
    steps = [timedelta(minutes=10), timedelta(minutes=20)]
    triplets = build_triplets_multi(refs, steps=steps, tolerance=timedelta(minutes=2))
    ds = TripletDataset(
        triplets,
        NORM,
        tile_size=64,
        augment=False,
        curriculum_epochs=10,
        curriculum=True,
    )
    ds.set_epoch(0)
    narrow = len(ds)
    ds.set_epoch(9)
    full = len(ds)
    assert narrow < full == len(triplets)
    ds.set_epoch(0)
    assert all(t.span == timedelta(minutes=20) for t in ds.active_triplets())


def test_curriculum_is_off_by_default(tmp_path):
    refs = _refs(n=24, tmp_path=tmp_path)
    triplets = build_triplets_multi(
        refs,
        steps=[timedelta(minutes=10), timedelta(minutes=20)],
        tolerance=timedelta(minutes=2),
    )
    ds = TripletDataset(triplets, NORM, tile_size=64, augment=False)
    ds.set_epoch(0)
    assert len(ds) == len(triplets)


def _jittered_refs(tmp_path: Path, n: int = 30) -> list[FrameRef]:
    """Real scan times drift by seconds; nominal 10-min frames are never exact."""
    t0 = datetime(2026, 9, 4, 0, 0, tzinfo=UTC)
    rng = np.random.default_rng(7)
    out = []
    for i in range(n):
        offset = timedelta(minutes=10 * i, seconds=float(rng.integers(-4, 5)))
        path = tmp_path / f"j{i}.npy"
        np.save(path, (250.0 + 20 * rng.random((96, 96))).astype(np.float32))
        out.append(FrameRef(t0 + offset, path, "goes19"))
    return out


def test_curriculum_buckets_jittered_spans_into_nominal_gaps(tmp_path):
    """Second-level jitter must not explode one gap width into dozens."""
    refs = _jittered_refs(tmp_path)
    triplets = build_triplets_multi(
        refs,
        steps=[timedelta(minutes=10), timedelta(minutes=20), timedelta(minutes=30)],
        tolerance=timedelta(minutes=2),
    )
    ds = TripletDataset(
        triplets,
        NORM,
        tile_size=64,
        augment=False,
        curriculum=True,
        curriculum_epochs=12,
    )
    assert len(ds._spans) == 3, f"jitter split the gaps into {len(ds._spans)} buckets"
    ds.set_epoch(0)
    # The narrowest bucket must hold a usable share of the data, not a single sample.
    assert len(ds) > len(triplets) * 0.2, f"epoch 0 exposed only {len(ds)} of {len(triplets)}"
    ds.set_epoch(11)
    assert len(ds) == len(triplets)
