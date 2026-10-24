# Pre-registration: the first and only test-split evaluation

Written while the six retraining runs are still in progress, before any model has been
scored on the 468 test triplets. Nothing in this project has yet produced a test-split
number, so every threshold below is fixed in ignorance of the answer, which is the one
condition under which fixing thresholds means anything.

Committed because the project's earlier headline comparison was *not* pre-registered,
and the audit of it (`docs/evaluation-audit.md`, `docs/multiseed-result.md`) found five
factors tested on one archive with the analysis chosen after seeing a null. This is the
replication that fixes that, and it only fixes it if written down first.

## The frozen target

| field | value |
|---|---|
| manifest | `experiments/manifests/final_split_v1.csv` |
| manifest SHA-256 | `4ff12c35244c2d78…` (full value in the `.json` sidecar) |
| test triplets | 468 |
| test ISO weeks | 8 |
| test sample digest | `4a94e83d87739ed0…` |

The digest is already recorded inside `checkpoints/clean_classical_s1337/best.pt` and
has been verified equal to the digest recomputed from the manifest's 468 test rows. Any
run whose `extra.test_digest` differs from that value was trained against a different
split and is not comparable.

## What will be scored

Three methods, **identical samples**, identical validity masks, identical normalisation
(`bt_min` 180 K, `bt_max` 330 K), identical target timestamps, identical metric code:

1. **linear** — the floor.
2. **farneback** — the real baseline, and the one the claim rests against.
3. **model** — SATTSR, one checkpoint per arm per seed.

Six arms: `{classical, raft} × {1337, 2024, 7}`, each selected on **validation** PSNR
and never on test.

### Sample count, declared now

**160 of the 468 test triplets**, taken by the existing `_subsample` helper, which
spreads evenly across the series rather than taking a prefix. Verified before writing
this: 160 covers all 8 ISO weeks (11, 12, 14, 14, 15, 16, 30, 48 per week), so the
bootstrap's resampling unit count is unchanged at 8.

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
