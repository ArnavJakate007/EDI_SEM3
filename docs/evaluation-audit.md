# Evaluation audit: what was contaminated, what survives, what it cost

Written at the point the leak was found, before any affected number was re-measured, so
the record is not reconstructed afterwards from the numbers that happened to survive.

## The defect

`sattsr evaluate` built its scoring triplets from every cached frame with no split at
all. Measured directly on the run behind the headline comparison:

```
evaluate scored 60 triplets
  seen in TRAINING : 53  (88%)
  from validation  :  7  (12%)
  neither          :  0
```

The baselines do not train, so Farnebäck and linear interpolation were unaffected. The
model's score was inflated, which means **every margin over a baseline measured through
`evaluate` was optimistic by an unknown amount** -- unknown because the mix of trained
and unseen frames varied with `--limit` and with the cache's contents.

The reports themselves could not reveal this: nothing in a report recorded which frames
had been scored. That is now fixed too (see *Provenance*, below).

## Retracted

| claim | where it appeared |
|---|---|
| model 40.13 dB vs Farnebäck 39.43 dB, **+0.70 dB** | `docs/flow-source-result.md`, chat |
| Himawari cross-sensor **+0.19 dB** | `docs/flow-source-result.md`, chat |
| the three-arm `evaluate` table (classical / raft / curriculum) | chat |

## Re-measured on held-out data

Same command, same checkpoints, scoring only frames the model never trained on:

| arm | n | model | Farnebäck | linear | vs Farnebäck |
|---|---|---|---|---|---|
| `ablate_refine_shallow` | 60 | 40.63 | 40.12 | 34.96 | **+0.51** |
| `ablate_refine_deep` | 60 | 40.74 | 40.12 | 34.96 | **+0.62** |

The margin over Farnebäck survives, at roughly 70-90% of the contaminated figure. These
are **validation-split** numbers, not final estimates -- see the next section.

## Standing evidence, labelled

Nothing below was measured through the leaking path. All of it is **validation or
day-held-out evidence**, which is a fair comparison between methods on unseen frames and
*not* an independent final estimate, because the same split chose `best.pt`.

| result | value | split | status |
|---|---|---|---|
| classical vs learned flow, 3 seeds, paired | +0.837 dB, 95% CI [+0.14, +1.53], p = 0.036 | validation, week-blocked | valid as validation evidence; **one seed confounded**, below |
| calibration | 0.125 K error, z-spread 1.036 | held-out triplets | valid as validation evidence |
| G2 / G3 / G4 gates | all negative | day-held-out | unaffected |
| direct vs recursive bisection | — | held-out days | unaffected |
| refinement depth | +0.12 dB | validation | valid as validation evidence |

## A second defect, found while repairing the first

Nine checkpoints would not load on current code. Two separate causes were tangled
together, and only one of them is a naming problem:

1. **A pure rename.** `92e7ca1` made the refiner configurable, turning fixed attributes
   into `nn.ModuleList`s and wrapping one `ResBlock` in an `nn.Sequential`. At the
   default depth the two modules compute the same function, so the rename is undone
   automatically on load. This is *proved*, not asserted:
   `tests/test_checkpoint_migration.py` keeps a frozen copy of the pre-refactor module
   and checks bit-identical output through a migrated checkpoint, plus a scrambled-weight
   control so a vacuous pass is impossible.

2. **A real architecture change, which cannot be migrated.** `0aabb0a` appended
   `|warped0 - warped2|` to the shared tensor, taking the refiner's input from 6
   channels to 7. Old weights were fitted without that channel and no value for it
   reproduces what they computed. Loading now fails with a sentence naming the remedy
   instead of a size mismatch on `refine.downs.0.0`.

### What that means for the multi-seed result

Auditing the six runs behind +0.837 dB by their refiner width:

| arm | seed | refiner input | written |
|---|---|---|---|
| `paper_classical` | 1337 | **6 ch** | 10-12 03:22 |
| `paper_classical` | 2024 | 7 ch | 10-12 03:46 |
| `paper_classical` | 7 | 7 ch | 10-12 04:11 |
| `paper_raft` | 1337 | 7 ch | 10-12 04:37 |
| `paper_raft` | 2024 | 7 ch | 10-12 05:03 |
| `paper_raft` | 7 | 7 ch | 10-12 05:30 |

The first run of the sweep was trained before the disagreement channel landed. So in the
**seed-1337 pair the classical arm had one fewer input channel than the raft arm it is
paired against** -- a second difference inside a design that varies one factor. The
per-seed deltas were +0.697 (s1337), +0.662 (s2024), +1.163 (s7).

Two things follow, and they point opposite ways:

- The confound is **adverse to the winner**. The classical arm was given *less*
  information on that seed and still won by +0.697, so the direction of the result is
  not at risk; if anything the clean delta is larger.
- The **p-value is not clean**. Dropping s1337 leaves two paired seeds, which cannot
  support an interval worth reporting. The honest repair is to retrain, not to drop.

## Repairs made

- **Third split.** `src/sattsr/data/splits.py` assigns whole ISO weeks to train, val and
  test, with an optional buffer and a purge of any sample touching two splits.
  `test` is withheld from fitting *and* from selection and is the only reportable split.
  Default fractions 61 / 20 / 20 by block: 1331 / 486 / 468 triplets.
- **Two split orders.** `stratified` (default) spreads every split across the archive's
  20-month range; `chronological` trains on the earliest blocks and tests on the latest.
  Chronological is deployment order and also a seasonal confound on this archive -- its
  test set is May-September 2026 against training that ends November 2025 -- so it is a
  robustness check reported beside the stratified number, never instead of it.
- **Frozen manifests.** `experiments/manifests/final_split_v1.csv` (+ the chronological
  variant) record sample id, sensor, all three timestamps, span, block, split and
  valid-pixel fraction, with a SHA-256 in a sidecar JSON.
- **Provenance in every report.** `evaluate` now records the git commit (marked dirty if
  the tree was), the checkpoint's SHA-256, the split name, whether that split is
  reportable, the per-split counts, the split parameters, a digest of the scored sample
  ids, and whether `--limit` truncated the run. A figure can now be matched to the
  population it came from.
- **`--split` is explicit.** Default `test`. Asking for `test` where none exists fails
  and says to use `--split val` and label it as validation, rather than silently serving
  another population -- which is precisely how the original leak survived.
- **CLI registration guard.** The first fix broke six tests by placing a helper between
  `@app.command()` and `def evaluate`, so Typer tried to build a command from a `Config`
  parameter. `tests/test_cli.py` now pins the command set exactly and builds every
  command's help, so an accidental registration fails one named test.

## Known remaining gaps

- **No reported number comes from the test split yet.** Every checkpoint on disk was
  trained under the two-way split, so its training set overlaps the new test blocks. The
  arms have to be retrained before a test-split figure exists; until then every figure
  in this repository is validation evidence.
- **8 test blocks** is a thin basis for a block bootstrap. Intervals from it will be
  wide, and should be reported wide rather than narrowed by resampling pixels.
- **46 days over 20 months** remains the binding constraint. Seed spread (~1.0 dB)
  still exceeds the effect being measured (~0.84 dB).

## Addendum: integrity verification of the retraining sweep

Checked against artifacts, not against the status of the runs.

### Verified from `checkpoints/clean_classical_s1337/best.pt`

| field | value |
|---|---|
| recorded commit | `8f458dd…-dirty` |
| refiner input channels | 7 |
| parameters | 1,126,544 |
| flow network present | no (classical arm) |
| loss weights | recon 1.0, ssim 0.25, smooth 0.05, consistency 0.10, radiometric 0.05, nll 0.0 |
| seed / block / order | 1337 / week / stratified |
| split counts | 1331 / 486 / 468 |
| selected at | epoch 36 on validation PSNR 39.825 |
| recorded `test_digest` | `4a94e83d87739ed0…` |
| manifest's test digest | `4a94e83d87739ed0…` — **match** |

The digest match is the chain that matters: the run records which 468 samples it was
forbidden to touch, and that set is byte-for-byte the frozen manifest's test rows.

### The `-dirty` marker, resolved rather than waved away

Run 1 recorded `8f458dd-dirty`; later runs record a later commit, so the sweep is not
single-commit. The files that differ between those commits are
`src/sattsr/eval/metrics.py` and `src/sattsr/eval/report.py` — both reachable from
`sattsr.cli`'s import graph, and neither called by the training path: `train/loop.py`
imports only `sattsr.config` and `sattsr.train.checkpoint`, and computes its own
`_batch_psnr`. The changes added an `mae` function, a dict key, and a metadata block.
No module in the training path changed, so the arms are numerically comparable.

Worth recording how this was established, because the first attempt got it wrong: a
`comm`-based comparison of the import closure against `git diff --name-only` returned
"nothing changed", which was a path-quoting artefact. Redone in Python it returned the
two files above. A verification that reports clean because it compared nothing is worse
than no verification.

### A third inert knob: `val_fraction` does nothing

`split_order` and `test_fraction` work. `val_fraction` does not. Measured across its
whole plausible range on the real archive:

| `val_fraction` | blocks train/val/test | triplets train/val/test |
|---|---|---|
| 0.05 | 25 / 8 / 8 | 1331 / 486 / 468 |
| 0.10 | 25 / 8 / 8 | 1331 / 486 / 468 |
| 0.15 | 25 / 8 / 8 | 1331 / 486 / 468 |
| 0.20 | 25 / 8 / 8 | 1331 / 486 / 468 |

41 blocks divide into eight 5-block strata plus one leftover, and inside a 5-block
stratum `max(1, round(5 * 0.10))` is 1 — so one val block per stratum, 20%, whatever
the config says. The configs ask for 10% validation and get 20%.

This is the same species as the other defects in this file: not an error, a plausible
wrong number. A reviewer reading `val_fraction: 0.1` beside a manifest showing 486 of
2285 would reasonably doubt the whole split description.

**Deliberately not fixed yet.** Changing the assignment mid-sweep would mean the six
arms were trained against different splits, which is the one thing the digest gate
exists to prevent. The fix — quota-based assignment by largest remainder, so the
achieved fractions match the requested ones, plus an assertion that they do — lands
after the sweep completes, and the sweep's split stays as frozen in
`final_split_v1.csv`.

### Reading hazard: `best.pt` mid-run

Half-way through the sweep the raft arm's best-so-far sat at epoch 19 of 40 with
validation PSNR 35.845, which against the completed classical arm's 39.825 looked like
a 4 dB gap. It was an unfinished run; two epochs later the same arm read 37.350.
`scripts/evaluate_sweep.py` now compares `last.pt`'s epoch against the configured epoch
count and excludes any arm still training, so an unfinished run cannot enter a table.
