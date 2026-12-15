# Pre-registration: the first and only test-split evaluation

Written while the six retraining runs are still in progress, before any model has been
scored on the 468 test triplets. Nothing in this project has yet produced a test-split
number, so every threshold below is fixed in ignorance of the answer, which is the one
condition under which fixing thresholds means anything.

Committed because the project's earlier headline comparison was *not* pre-registered,
and the audit of it (`docs/evaluation-audit.md`, `docs/multiseed-result.md`) found five
factors tested on one archive with the analysis chosen after seeing a null. This is the
replication that fixes that, and it only fixes it if written down first.

## The frozen target: one split per seed, not one split

Amended before any test scoring, after the artifacts corrected the first draft of this
section. It described a single manifest, which was wrong about the project's own
design: the seed sets **both** weight initialisation and which weeks are held out, so
each seed has its own train/val/test split and its own manifest.

That is deliberate and it is the stronger design. A result that survives only one
particular choice of held-out weeks is not a result, and the ~1 dB spread this project
measures across seeds is mostly split difficulty rather than initialisation. The
pairing that makes the comparison valid is **within** a seed: the two arms of a seed
share an identical test split, verified by digest.

| seed | manifest | SHA-256 | train / val / test |
|---|---|---|---|
| 1337 | `final_split_v1_s1337.csv` | `4ff12c35244c2d78…` | 1331 / 486 / 468 |
| 2024 | `final_split_v1_s2024.csv` | `e0176748a64cae18…` | 1449 / 462 / 374 |
| 7 | `final_split_v1_s7.csv` | `2b6106e1a65f02b4…` | 1420 / 415 / 450 |

Verified from the artifacts: within each of seeds 1337, 2024 and 7 the classical and
raft arms carry **identical** `test_digest` values, and across seeds the three digests
are distinct. `scripts/evaluate_sweep.py --audit-only` prints that check.

The first version of the gate compared every arm against seed 1337's manifest and
therefore excluded the valid 2024 and 7 arms as "trained against a different test
split". The gate was wrong, not the runs. It now looks up the manifest for an arm's own
seed and additionally reports whether a seed's two arms are paired.

## What will be scored

Three methods, **identical samples**, identical validity masks, identical normalisation
(`bt_min` 180 K, `bt_max` 330 K), identical target timestamps, identical metric code:

1. **linear** — the floor.
2. **farneback** — the real baseline, and the one the claim rests against.
3. **model** — SATTSR, one checkpoint per arm per seed.

Six arms: `{classical, raft} × {1337, 2024, 7}`, each selected on **validation** PSNR
and never on test.

### Sample count, declared now

**160 test triplets per arm**, taken by the existing `_subsample` helper, which spreads
evenly across the series rather than taking a prefix. Verified for seed 1337 before
writing this: 160 of its 468 covers all 8 ISO weeks (11, 12, 14, 14, 15, 16, 30, 48 per
week), so the bootstrap's resampling unit count is unchanged at 8. Each seed's test
split has its own size (468, 374, 450), so the reported fraction differs per seed and
the sample count is stated per arm rather than once.

The reason is cost, stated plainly rather than hidden: scoring three methods on one arm
runs about 9 s per triplet, so the full 468 is ~70 min per arm and ~7 h for six, against
~2.4 h at 160. The subsample is chosen by time position alone, before any score exists,
and is identical for every arm and every method. It will be reported as 160 of 468, not
as "the test set".

## Primary hypothesis

**H1. SATTSR with classical flow beats Farnebäck on the test split, in kelvin.**

- Primary metric: **MAE in kelvin**, paired per scene, bootstrapped over whole ISO weeks.
- MAE rather than PSNR because the question is radiometric accuracy, and PSNR on a
  150 K range is a monotone restatement of MSE that reads larger than it is. PSNR is
  reported for comparability with the literature, not as the primary.
- **Accepted** if the paired margin is positive and its 95% block-bootstrap interval
  excludes zero on MAE **and** RMSE, in at least 2 of 3 seeds.
- **Rejected** if the interval includes zero on MAE in 2 or more seeds.

## Secondary hypotheses

**H2. Classical flow beats learned RAFT-lite initialisation.** The +0.837 dB validation
effect, replicated. Paired by seed, three seeds. Accepted only if all three per-seed
deltas are positive *and* the mean exceeds +0.3 dB; the seed-1337 pair that carried this
before was confounded by a 6-vs-7-channel refiner, so this is the first clean test of it.

**H3. The direction holds per week.** Reported as the number of the 8 test weeks in
which the model beats Farnebäck on MAE. A result driven by 2 of 8 weeks is a different
finding from one holding in 7 of 8, and the aggregate hides which.

## Stated in advance: what will NOT be concluded

- **Eight blocks cannot support a calibrated 95% interval.** A percentile bootstrap over
  8 units resolves its tails to about 1/8. Intervals will be reported as indicative
  spreads with the block count attached, and "excludes zero" will not be written as a
  p-value. `Interval.too_few_blocks` flags this automatically below 8 blocks.
- **No multiple-comparison credit is claimed.** Three seeds × two baselines × four
  metrics is twenty-four intervals. The acceptance rule above is deliberately a
  conjunction across metrics and a majority across seeds, so a single lucky interval
  cannot carry the result.
- **The chronological split is a separate experiment, not a re-analysis.** 5 of its 8
  test blocks are stratified-*training* blocks, so scoring a stratified-trained model on
  the chronological test set is contaminated and will not be done. Answering the
  distribution-shift question requires six more runs under the chronological split, and
  is scoped as a follow-on rather than smuggled in.

## Failure handling

- An arm whose `extra.test_digest` does not match the frozen manifest is excluded and
  reported as excluded, not re-split to fit.
- If fewer than three seeds complete, the seed count is reported as what it is, and H2
  is marked unresolved rather than evaluated on two.
- If the result is null, it is reported as null. The archive is 46 days over 20 months
  and seed spread (~1 dB) exceeds the effect being measured (~0.84 dB); a null here is
  an informative statement about that regime, and adding days until the interval clears
  zero is the specific failure this document exists to prevent.

## Addendum, written after the first test evaluation and before any re-scoring

### What the first run found

The pre-registered analysis ran on all six arms and returned **H1 REJECTED** (1 of 3
seeds) and **H2 ACCEPTED** (3 of 3 seeds, every metric, every interval clear of zero,
mean +1.24 dB). That record stands and is not revised by anything below.

A post-hoc diagnostic -- for understanding, with nothing selected on it -- traced the H1
rejection to four triplets. In 22 of 24 (seed, week) pairs the model beats Farneback by
+0.05 to +0.11 K MAE; in the other two it loses by ~0.47 K, and each such week's loss is
one or three triplets with 7-13 K MAE where Farneback made 1-4 K. Every one of those
triplets contains a degraded frame: 65-91% finite, unphysically warm pixels up to
329.6 K. Only 6 of the archive's 2,385 frames are below 95% finite, and all six sit at
04-05 UTC in April or September -- consistent with equinox eclipse / midnight stray
light at GOES-East, a hypothesis the cache cannot confirm because DQF flags were not
kept.

### The protocol deviation

The pre-registration required identical normalisation and identical validity masks for
every method. The run did not deliver that for missing data. `normalize_bt` maps NaN to
0.0 -- 180 K, colder than any cloud top -- on the model path, while the Farneback
baseline fills missing pixels with the field mean. A region missing from one input
therefore reached the model as an ultra-cold cloud appearing between frames, and only
the model. Training never showed it this: the dataset applies a joint validity mask to
all three frames, so a missing region is static and loss-masked.

Established causally on **seed 1337's validation triplets** (2025-04-10 04-05 UTC), not
on any test split: same model, same triplets, only the fill changed. Degraded triplets
went from 4.1-11.5 K MAE under the 180 K fill to 0.89-3.56 K under the field-mean fill,
against Farneback's 0.92-3.60 K. Clean triplets were identical under both fills.

### The fix, chosen by the protocol rather than by any score

`fill_missing` gives the model exactly the rule the baselines already use: each frame's
missing pixels take that frame's own finite mean, before tiling. It was chosen because
the pre-registration demands identical inputs across methods, not because it scores
better; no candidate fill was compared on test data. Output masking is unchanged and
already identical across methods.

### Secondary analysis, fixed now

Labelled **protocol-corrected, secondary, not confirmatory**. It cannot overturn the
H1 verdict above, because the decision to look for a defect was prompted by the result.

- Same six checkpoints, same 160 triplets per arm, same seeds, same metrics, same
  acceptance rules for H1, H2 and H3, unchanged analysis script.
- Written to `reports/test_fixed/`. The original reports are not modified.
- **Integrity check, falsifiable:** on every triplet whose three frames are 100% finite,
  `fill_missing` returns its input unchanged, so the model's per-sample metrics must
  match the original run to within GPU floating-point noise (|delta MAE| < 1e-3 K).
  Baseline metrics must match exactly, since baseline code did not change. Any larger
  difference means something other than the fill changed, and the re-run is void.

### Confirmatory test of H1, deferred to data nobody has seen

The 10-minute test split has now been looked at in detail and cannot carry a
confirmatory H1. That test belongs to the one-minute mesoscale archive's own frozen
test split, pre-registered separately before it is scored.
