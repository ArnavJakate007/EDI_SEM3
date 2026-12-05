# Pre-registration: INSAT multi-seed replication (H1-INSAT, H2-INSAT)

Written before any of the three seeds below has been fine-tuned or scored under this
design. Mirrors the discipline `docs/h1prime-preregistration.md` used for GOES: fix the
models, the data, and the rule before anything is run.

## Why this test exists

Both INSAT result docs (v1 and v2) reported a single seed (1337), with no confidence
interval -- unlike the GOES work, which used 3 seeds and a block bootstrap to tell a real
margin from noise. The v2 margin over Farneback (+0.40 dB PSNR) and the margin fine-tuning
adds over zero-shot (+0.42 dB PSNR) are both currently unvalidated by this standard. This
test fixes that gap directly, on the same 50-day archive.

## Models

- **Starting checkpoint**: `checkpoints/clean_classical_s1337/best.pt` for every seed --
  the same GOES-trained arm both prior INSAT runs started from. This checkpoint is also,
  unmodified, the "zero-shot" arm.
- **Fine-tuned arm**: retrained fresh for all three seeds, including 1337, under the
  current code -- not reusing `checkpoints/insat/best.pt`, because that checkpoint
  trained before the triplet-deduplication fix
  (`src/sattsr/data/triplets.py::build_triplets`, this session) that removed one
  duplicate-target triplet from the training set. Retraining all three seeds under
  identical, corrected code keeps them comparable to each other.
- Per this project's established convention (`scripts/sweep_flow_source.py`), **the seed
  sets both weight init and the day-quota split** -- each seed gets its own train/val/test
  assignment from `assign_blocks`, not a shared split. This is a stronger robustness test:
  it checks the result survives both re-initialisation and re-partitioning of the archive,
  not just re-initialisation alone.

## Data

All 50 fetched+verified INSAT-3DR days (`experiments/insat_plan.json` phases 1-3), exactly
as used for v2. No new days are fetched for this test. `configs/insat.yaml`'s existing
`val_fraction=0.2`, `test_fraction=0.2`, `split_order=quota`, `split_block=day` are kept;
only `seed` varies, to {1337, 2024, 7} -- the same three seeds the GOES work used, chosen
for consistency, not because INSAT behaves like GOES.

## Pipeline

For each seed:
1. `sattsr finetune -c <per-seed config> --checkpoint checkpoints/clean_classical_s1337/best.pt`
   -> `checkpoints/insat_multiseed_s{seed}/best.pt`. Same hyperparameters as v2 (10
   epochs, lr 5e-5, head LR multiplier 10x, no frozen layers) -- this test is about
   seed/split robustness, not a hyperparameter search.
2. `sattsr evaluate` the fine-tuned checkpoint on that seed's own test split
   (`methods=model,farneback`).
3. `sattsr evaluate` the unmodified zero-shot checkpoint on the same seed's test split
   (`methods=model`), so the zero-shot comparison also sees that seed's own test triplets,
   not seed 1337's.

## Rules, fixed before any seed is scored

- **H1-INSAT** -- fine-tuned model beats Farneback on MAE *and* RMSE, block-bootstrap
  interval (block="day", matching the split's own unit) excluding zero, in at least 2 of
  3 seeds.
- **H2-INSAT** -- fine-tuning improves over zero-shot: per-seed PSNR delta
  (fine-tuned minus zero-shot) positive in all 3 seeds, mean above +0.2 dB (half of
  v2's single-seed +0.42 dB estimate, chosen as a conservative bar rather than
  reusing the number this test is meant to check).
- **H3-INSAT** -- per-test-day direction on MAE, reported, not gated.

Analysed by `scripts/insat_multiseed_analysis.py` over `reports/insat_multiseed/`, modelled
directly on `scripts/paired_seeds.py`.

## Threats, stated before the result

- **Each seed's test split is a different 10 days.** A pass means the result holds under
  re-partitioning, which is a stronger claim than GOES's H1 (classical vs Farneback, same
  split every seed in that design's case) -- but it also means per-seed numbers are not
  directly comparable to each other the way GOES's seeds were; only the sign and the
  cross-seed aggregate are meaningful here, consistent with how `sweep_flow_source.py`
  already treats GOES seeds that reshuffle the split.
- **Retraining seed 1337 changes its checkpoint.** The currently-committed
  `checkpoints/insat/best.pt` and its reported v2 numbers
  (`docs/insat-finetune-result-v2.md`) are not touched or replaced by this test --
  they remain the documented primary result. This test's seed-1337 arm is a fresh,
  separate checkpoint (`checkpoints/insat_multiseed_s1337/`) used only for the
  multi-seed analysis, not a replacement.
- **10 test days per seed is a small block count** for a bootstrap interval, same
  caveat `paired_seeds.py` already states for GOES at 8-10 weeks: indicative spreads,
  not calibrated 95% intervals.
