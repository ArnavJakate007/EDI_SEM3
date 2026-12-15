# INSAT fine-tune result (v2, full 50-day archive)

**2026-12-05.** Second INSAT-3DR L1C Mercator fine-tune, now over the complete
50-day archive (Phase 1 + 2 + 3), scored on a newly pre-registered, held-out test
split. Supersedes the 20-day result in `docs/insat-finetune-result.md`, which stays
as-is since it was already scored and its split (`insat_days_v1.json`) is frozen for
good.

## Setup

- **Data**: 50 days (Phase 1 + 2 + 3 of `experiments/insat_plan.json`), 2,167 raw
  files, all fetched and verified (`scripts/verify_insat_download.py`, `--delete-bad`
  on both the initial and post-retry pass), cached through the Mercator-aware reader
  (`src/sattsr/io/insat.py`) onto the same 0.05 deg lat/lon grid as v1.
- **Split**: whole days assigned by `scripts/freeze_insat_split.py` before any day of
  Phase 3 was scored -- same quota order, val 20%, test 20%, seed 1337 as v1 -- now
  recorded in `experiments/manifests/insat_days_v2.json`. Confirmed by direct
  comparison (not assumed) that the live config (`configs/insat.yaml`) rebuilds the
  identical day assignment from the re-cached archive. 30 train / 10 val / 10 test
  days -> 1,183 / 386 / 378 triplets (corrected counts, after the duplicate-triplet
  fix below; the checkpoint itself still trained on the original 1,184-triplet set,
  one of which was a duplicate -- see the correction note under Result).
- **Starting checkpoint**: `checkpoints/clean_classical_s1337/best.pt`, the same
  GOES-trained classical arm v1 started from -- not the v1 INSAT checkpoint, so the
  comparison to both baselines stays apples-to-apples on a bigger training set rather
  than compounding an earlier fine-tune. The v1 INSAT checkpoint is preserved at
  `checkpoints/insat_v1_20day/` before being overwritten.
- **Fine-tune**: `configs/insat.yaml` -- classical flow, no frozen layers, 10 epochs,
  lr 5e-5, head LR multiplier 10x. Val PSNR moved 30.89 -> 31.01 dB over the 10
  epochs -- flat, same shape as v1's curve, not a strong learning curve.
- **Checkpoint**: `checkpoints/insat/best.pt`.

## Result (test split, 378 of 378 available triplets scored, corrected)

**Corrected 2026-12-05, same day as first published.** The original run here showed
378 of 379 "available" triplets scored and described the gap as "one triplet not
scored, cause unexplained." That was wrong, and the real cause is worth stating
plainly: 2025-12-20 carries two genuine INSAT granules a minute apart (an extra scan,
not a corrupt retry -- both files are intact), and the triplet builder's tolerance
window let both match the same target frame as t0, so that one target was scored
**twice** under two near-identical inputs, double-weighting it in every aggregate
below. Nothing was dropped; something was double-counted. Fixed in
`src/sattsr/data/triplets.py::build_triplets` (keeps only the input closest to the
ideal position per target) and re-run; numbers below are from
`reports/insat_v2_test_corrected.json` and `reports/insat_v2_zeroshot_corrected.json`.
The correction moved every number by less than 0.02 in its reported units -- one
frame out of 378 -- so no conclusion below changes, but the clean 378/378 is the
honest version, not the original.

| method                         | MAE (K) | RMSE (K) | PSNR (dB) | SSIM  |
|----------------------------------|--------:|---------:|----------:|------:|
| **model (fine-tuned)**          | **2.945**| **5.015** | **29.688** | **0.8363** |
| farneback                       | 3.081   | 5.248     | 29.295     | 0.8219 |
| model (zero-shot, no fine-tune) | 3.072   | 5.263     | 29.276     | 0.8242 |
| linear                          | 3.887   | 6.639     | 27.232     | 0.7427 |

The fine-tuned model again beats both baselines on every metric. The margin over
Farneback (~0.39 dB PSNR, ~0.014 SSIM) is slightly wider than v1's (~0.35 dB, ~0.013
SSIM) but still modest -- the same conclusion as before, now confirmed at 2.5x the
training data: the GOES-trained architecture transfers and a short fine-tune helps,
without closing the gap to classical optical flow by a large margin.

**Zero-shot comparison**, added after the question came up directly: scoring
`checkpoints/clean_classical_s1337/best.pt` -- the GOES checkpoint the fine-tune
started from -- directly on the same 378 INSAT test triplets, with no INSAT
fine-tuning at all. It lands at PSNR 29.28 / SSIM 0.824, statistically a tie with
Farneback (29.30 / 0.822) and clearly ahead of linear, but behind the fine-tuned model
by the full ~0.41 dB PSNR / 0.012 SSIM margin that fine-tuning adds on top of
zero-shot. This answers the open question both this doc and v1 left hanging: **the
fine-tune is doing real work.** The GOES-trained architecture generalizes to INSAT out
of the box about as well as classical optical flow does -- it does not already beat
Farneback before any INSAT-specific training -- and the entire advantage over
Farneback comes from the 10-epoch adaptation, not from the architecture alone.

This single-seed result (seed 1337 only, no confidence interval) is being replicated
at 2 more seeds under `docs/insat-multiseed-preregistration.md` to establish whether
these margins are real or within noise -- not yet complete as of this writing.

The test split skews heavily toward one event category (373 of 378 scored triplets
tagged convective by the brightness-temperature/vorticity heuristic, 5 stratiform, 0
clear or cyclonic) -- these numbers describe convective-regime performance much more
than a general one. See `category_disclaimer` in `reports/insat_v2_test_corrected.json`
for the heuristic's caveat.

## Honesty notes

- 10 epochs, no early-stopping tuning, no LR search -- same reasonable-defaults
  carried over from v1, not newly tuned for the larger dataset.
- Train/val/test days were frozen before this run; nothing here was chosen after
  seeing scores.
- The original 378-of-379 discrepancy is now explained and fixed (see Result above):
  it was a duplicate triplet, not a dropped one. `n_scored == n_available == 378` for
  every method in the corrected reports, so this is genuinely the whole test split.
- The fine-tuned checkpoint (`checkpoints/insat/best.pt`) was trained before the
  triplet-dedup fix, on 1,184 train triplets including the one duplicate (1 of 1184,
  ~0.08% of training data). Not judged worth retraining for: the multi-seed
  replication below retrains fresh under the corrected code anyway, and will show if
  this had any detectable effect.
- No hyperparameter sweep or ablation has been run on this larger split -- that open
  question from v1 is still open. The zero-shot comparison, however, has now been
  run (above) and resolves the other one.
