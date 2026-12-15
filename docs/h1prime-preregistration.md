# Pre-registration: H1′ and H2′, the confirmatory replication on unseen weeks

Written before any model has been scored on a mesoscale test day, while 38 of the 48
planned days have not yet been downloaded.

## Why this test exists

H1 -- the model beats Farneback in kelvin -- was **rejected** as pre-registered, and
passes 3 of 3 seeds only in a protocol-corrected secondary analysis that was reached by
hunting for a defect after a disappointing result (`docs/test-result.md`). That route
inflates false positives even when the defect is real, so the secondary result cannot
establish the claim. This test can, because nothing about it is chosen after the fact:
the models are frozen, the rule is H1's own, and the data is in weeks no 10-minute
model has seen in any role.

## Models: frozen, not retrained, not reselected

The six `clean_{classical,raft}_s{1337,2024,7}/best.pt` checkpoints exactly as scored on
the 10-minute test split, selected on 10-minute validation, SHA-256 as recorded in
`experiments/test_eval_audit.json`. Any checkpoint whose hash differs is excluded.

The IFNet ablation is running and may find a smaller model just as good. That would be
an efficiency result on its own; it does **not** change which models are tested here.
Swapping in a model chosen after seeing ablation results would be selection.

## Data: the frozen mesoscale test days

`experiments/manifests/mesoscale_days_v1.json`, frozen before most of its days existed
on disk: **10 test days**, 2025-05-28 to 2026-10-16, two to three per season. Each sits
in an ISO week that no 10-minute split manifest touches, under any seed, in any role.
Two test days (2025-05-28, 2025-08-11) were on disk at freeze and had only been
QC-checked. A test day that fails to fetch is reported as missing, never replaced.

## Triplets

For each test day, frames are taken in time order and `t0` is every tenth frame --
positions 0, 10, 20, ... -- so consecutive triplets do not near-duplicate one another.
`t1` and `t2` are the frames nearest `t0 + 10 min` and `t0 + 20 min` within one
minute (`build_triplets`, step 10 min, tolerance 1 min, filtered to the grid). That is
the 10-minute task exactly: two frames 20 minutes apart, the target at the midpoint.
Every such triplet is scored; there is no subsampling.

## Pipeline

The current code, including `fill_missing`, so missing pixels reach the model as they
reach the baselines. QC found every new mesoscale frame 100% finite, so it should be a
no-op here. Inference tiling as the models' own configs set it (256-pixel tiles, which
on 210-pixel frames reduce to 208), normalisation 180-330 K.

## Rules: H1's and H2's, unchanged

- **H1′** -- classical model beats Farneback on MAE **and** RMSE, block-bootstrap
  interval clear of zero, in at least 2 of 3 seeds.
- **H2′** -- classical beats learned RAFT-lite: all three per-seed PSNR deltas positive,
  mean above +0.3 dB.
- **H3′** -- direction per test day, reported.

Analysed by `scripts/paired_seeds.py`, unchanged, over `reports/h1prime/`. Each test day
is its own ISO week, so the bootstrap resamples ten blocks.

## Threats, stated before the result

This is a replication **and** a transfer, and the two cannot be separated afterwards:

- **Geography.** Mesoscale sectors are placed on active weather, so these scenes are
  likely more convective, and harder, than the fixed 10-minute box.
- **Frame size.** 210 x 210 against 875 x 1125: far more of each frame sits near a tile
  or frame edge, where the model sees padding.
- **Product.** Mesoscale and full disk are the same instrument, channel and calibration,
  regridded by the same `Goes19Reader` code, but scanned at different moments within
  each minute.

So a **pass** is the stronger result: the claim held under transfer it was not tuned
for. A **fail** means the claim is **not established**. A diagnosis may follow, as it did
for H1, but it can only motivate a new pre-registered test on new data; it cannot
rescue this one.

## Disclosed in advance

A legacy training day, 2025-07-17 -- train-only in this archive, and in no 10-minute
split week -- is used once to check the evaluator runs and measure its cost. Its scores
are not reported and decide nothing.

## Addendum: H4', the compact model -- registered before any test day was scored

Written at 03:53 on 2026-10-25, with 28 of the 48 planned days still to download and
no mesoscale test day scored by any model.

The IFNet ablation (`docs/ifnet-ablation-result.md`) found the 32-channel model --
408,560 parameters, 64% fewer than A0 -- non-inferior on **validation**. That is a
model-selection result. H4' asks whether it holds on data that selected nothing.

- **Models.** `ifnet_width_s{1337,2024,7}/best.pt`, SHA-256 frozen in
  `experiments/h4prime_audit.json` before this was written, against A0 -- the same
  `clean_classical_s{seed}/best.pt` checkpoints H1' tests. `best.pt` for both because
  these are the deployable models, each selected on 10-minute validation by the same
  rule. The ablation used `last.pt` so that no arm gained from choosing its best epoch
  on the split that then scored it; here neither model has seen these days, so that
  concern does not arise. (On validation the two readings agreed.)
- **Triplets.** Exactly H1''s: same days, same grid, same pipeline.
- **Rule.** The ablation's, unchanged: d = width MAE minus A0 MAE per seed; delta = 25%
  of A0's MAE margin over Farneback on the same test triplets; superior if d < 0 in
  every seed, inferior if mean d >= delta, inconclusive if mean d < delta but one seed
  exceeds 2 delta, otherwise non-inferior. **If A0's margin over Farneback is zero or
  negative -- that is, if H1' fails -- H4' is not evaluable**: there is no advantage
  left to preserve, and a margin defined from it would be meaningless.
- **Multiplicity.** H1', H2' and H4' are three questions on one test set, each with its
  own rule fixed in advance. None is used to choose another, they are reported
  separately, and no correction is applied -- stated rather than implied.

H1' still tests the original A0 models. H4' adds a planned comparison; it substitutes
nothing.
