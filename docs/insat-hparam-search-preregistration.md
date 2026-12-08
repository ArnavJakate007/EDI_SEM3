# Pre-registration: INSAT hyperparameter search

Written before any of the nine runs below has been fine-tuned or scored under this
design. Mirrors the discipline `docs/insat-multiseed-preregistration.md` used earlier:
fix the grid, the selection metric, and the confirmation step before anything runs.

## Why this test exists

Every INSAT fine-tune so far (v1, v2, v3, the RAFT ablation) has reused the exact
hyperparameters GOES tuning settled on: `lr=5e-5`, `lr_head_multiplier=10`, `epochs=10`.
Nothing about those three numbers was ever re-validated for INSAT -- they were inherited,
not searched, as `configs/insat.yaml`'s own comment on `freeze_prefixes` already flags for
that one setting. This closes that gap for the two hyperparameters most likely to matter
(`lr`, `lr_head_multiplier`), on the split this project now treats as primary
(`configs/insat_v3.yaml`, the pinned-stratiform split).

`epochs` is deliberately NOT a swept dimension here. Training logs across every run this
session show val PSNR plateauing (and occasionally dipping) well before epoch 10 already
(e.g. `insat_v3`: epoch 7 val_psnr=30.43, epoch 10=30.48 -- motion within noise), so more
epochs is not an obviously promising axis, and `best.pt` already tracks the best epoch
within a run regardless of how many are requested. Sweeping it would roughly double the
grid for a dimension the existing logs don't motivate.

## Grid

Fixed for every run: classical flow, `configs/insat_v3.yaml`'s data/split settings
unchanged (pinned-stratiform split, seed 1337), `epochs=10`, `freeze_prefixes=[]`,
starting checkpoint `checkpoints/clean_classical_s1337/best.pt` (the same GOES arm every
prior INSAT run started from).

Swept, full factorial, 9 combinations:

- `lr` in {2.5e-5, 5e-5, 1e-4} -- half, equal to, and double the inherited value.
- `lr_head_multiplier` in {5, 10, 20} -- half, equal to, and double the inherited value.

The center point (`lr=5e-5`, `lr_head_multiplier=10`) is the already-documented
`insat_v3` run (`docs/insat-stratified-split-result.md`) and is re-run fresh under this
script for a directly comparable number, not reused from that checkpoint.

## Selection rule, fixed before any run is scored

**Selection uses validation PSNR only** -- each run's `best.pt` already stores the best
epoch's val PSNR (`sattsr.train.loop.train`'s `best_metric`), so no extra evaluation is
needed to rank the 9 runs. The winner is whichever combination has the highest best-epoch
val PSNR. Ties (within 0.01 dB) break toward the smaller `lr_head_multiplier`, then
toward the inherited `lr=5e-5`, to prefer the simpler/already-validated setting absent a
real difference.

**The test split is touched exactly once**, after the grid is fully scored and the winner
fixed by the rule above: the winning combination's checkpoint, and only that one, gets
`sattsr evaluate --methods model,farneback` on `insat_v3`'s test split. This is the one
number compared against the existing `insat_v3` result
(model PSNR 29.626 dB convective-category, from `docs/insat-stratified-split-result.md`'s
table) to say whether the search found a real improvement. No other combination's
checkpoint is evaluated on test, so this is not a multiple-comparisons fishing expedition
against the test set -- only against val, where that is an accepted cost.

## Threats, stated before the result

- **Single seed (1337) for every grid point.** This is a search over hyperparameters, not
  a replication of a result -- extending it to multiple seeds would multiply the run count
  by 3 for a question (does the chosen lr/multiplier transfer) that is secondary to
  finding a reasonable operating point at all. If the winner meaningfully beats the
  center point on test, it becomes a multi-seed replication candidate next.
- **Val-only selection can overfit the val split.** With only 10 val days, a 9-way search
  picking the single best val PSNR has some chance of rewarding a combination that happens
  to suit those particular days. The one-shot test confirmation step exists specifically
  to catch this: if the winner's test margin over the documented `insat_v3` number is not
  at least directionally consistent with its val margin, that is reported as a sign of
  val-overfitting, not hidden.
- **The grid is coarse (3x3, half/1x/2x) and centered on the inherited values.** A result
  showing the center point wins is a legitimate, useful finding (the inherited
  hyperparameters were already near-optimal) and would not be treated as a failed search.
- **9 sequential fine-tunes at ~10-15 min each (observed range this session) is the
  compute budget.** No early-stopping across combinations is used -- every combination
  runs its full 10 epochs, since the point is a clean comparison, not speed.
