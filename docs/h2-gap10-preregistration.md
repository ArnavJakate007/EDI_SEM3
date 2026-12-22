# Pre-registration: H2-gap10 — densification from a gap

Written 2026-12-22, before any test-set frame is scored on this task.
All checkpoints already exist and are frozen. Any result obtained before
this document is committed does not count as a confirmatory test.

The scoring script must refuse to run unless this file is committed and
clean (no uncommitted changes), and must write both this file's SHA-256
(of the raw file bytes) and the git commit hash of the last commit that
touched this file into every result JSON it produces.

**Amendment 2026-12-22 (after original commit 287cae1):** The scoring
script now records `preregistration_sha256` as the SHA-256 of the raw
file bytes (not the git internal blob hash), and `preregistration_commit`
as the full 40-character git commit hash. A durable copy of the file hash
is stored in annotated git tag `prereg-h2-gap10` (tag message contains
the SHA-256). No test data has been seen; this amendment records a
methodological clarification only.

## Background

H1-prime showed that the 10-minute-trained models beat Farneback by
0.075 to 0.079 K MAE (356 triplets, 10 mesoscale hold-out weeks,
10-minute cadence; reports/h1prime/). H2-1min showed that 1-minute-
trained models beat the linear baseline on a 2-minute gap (ΔPSNR +2.59
dB; recorded result for 3 seeds, but the s1337 1-minute checkpoint was
overwritten on 2026-12-21 and cannot be re-verified; the rule passes on
the 2 hash-verified seeds s2024 and s7). Neither test measures
densification: given only two real
observations bounding a gap, can the model reconstruct all intermediate
frames to useful accuracy?

This test asks that question on an 8-minute gap (primary arm), where
recursive bisection at t=0.5 produces frames at t=1/8, 2/8, …, 7/8
using only midpoint predictions — the same mode the models were trained
in. Two additional arms are exploratory: a secondary arm runs the
1-minute-trained checkpoints on the same 8-minute gap, and a third arm
tests the 10-minute-trained checkpoints at a 10-minute gap using direct
prediction at non-midpoint values.

---

## Arms

### Arm 1 — 8-minute gap, 10-min-trained checkpoints, 3 seeds (PRIMARY)

**Models:** `checkpoints/clean_classical_s{1337,2024,7}/best.pt`
Selected by best validation PSNR on each seed's own 10-minute val weeks
(`experiments/manifests/final_split_v1_s{seed}.json`). These are the
same checkpoints evaluated in H1'.

**Inference:** `bisect_pair(model, i0, i2, factor=8)` from
`src/sattsr/infer/recursive.py`. Factor 8 is a power of two; every
intermediate frame is synthesized by repeated midpoint prediction
(t=0.5 only), which is the mode these checkpoints trained on. No
out-of-distribution inference.

This arm carries the acceptance rule.

### Arm 2 — 8-minute gap, 1-min-trained checkpoints, 3 seeds (SECONDARY, no acceptance rule)

**Checkpoint integrity note:** Only checkpoints whose current SHA-256 matches
the value recorded in their H1-1min result JSON are used. s2024 and s7
are verified. s1337's checkpoint (`paper_classical_1min_s1337/best.pt`)
was overwritten on 2026-12-21T18:29Z (five days after H1-1min scoring on
2026-12-16T21:57Z); the original is not recoverable. **Arm 2 uses only
the s2024 and s7 checkpoints.** The s1337 file is not scored in this arm.

**Models:** `checkpoints/paper_classical_1min_s{2024,7}/best.pt`
Trained by `scripts/train_1min.py` using `configs/paper_classical_1min.yaml`.
Validation weeks are assigned at training time by `three_way_split` in
`src/sattsr/cli.py` using the seed and `split_1min_v1.csv` as the frame
source. `split_1min_v1.csv` provides week membership for block assignment;
the manifest's `split` column is not used to assign val rows.

**Note on split provenance:** The checkpoints contain only model weights
(`best.pt`, `last.pt`); no config or training log is embedded. The
train/val week assignment below is **reconstructed from code** by
re-running the same `three_way_split` logic with the same seed and
manifest that `train_1min.py` uses. The last commit to `src/sattsr/cli.py`
(2026-12-16T07:15Z) and `scripts/train_1min.py` (2026-12-16T06:50Z)
pre-date all three checkpoints (s2024: 2026-12-16T13:47Z; s7:
2026-12-16T15:57Z; s1337: 2026-12-21T18:29Z), so the split code was
frozen before the checkpoints were written. The reconstruction is
therefore faithful, but it is a reconstruction, not a saved record.

**Leakage check — Arm 2 1-min checkpoints vs H2-gap10 test weeks
(reconstructed from split_1min_v1.json, seed 1337 canonical):**

The 1-min checkpoints' train/val/test week blocks are reconstructed from
`experiments/manifests/split_1min_v1.json` (seed 1337 canonical; other
seeds derive deterministically from their seed but share the same CSV):

- 1-min train weeks: (2025,17–18,20,22,26–27,31,33–35,39–41,44–45,48–49),
  (2026,1–2,4–5,7–9,13–15,17,19,21,24,28,30–32,36,38,40–41,43)
- 1-min val weeks: (2025,23), (2025,37), (2025,52), (2026,11),
  (2026,23), (2026,39)
- 1-min test weeks (frozen, same as H2-gap10 clean set): (2025,21),
  (2025,29), (2025,36), (2025,42), (2025,51), (2026,6), (2026,12),
  (2026,18), (2026,26), (2026,33), (2026,42)

Cross-reference of H2-gap10 clean test weeks ((2025,21) and (2025,51)
already excluded) against 1-min train/val weeks:

| H2-gap10 test week | 1-min train | 1-min val |
|---|---|---|
| (2025, 29) | clean | clean |
| (2025, 36) | clean | clean |
| (2025, 42) | clean | clean |
| (2026, 6) | clean | clean |
| (2026, 12) | clean | clean |
| (2026, 18) | clean | clean |
| (2026, 26) | clean | clean |
| (2026, 33) | clean | clean |
| (2026, 42) | clean | clean |

**No leakage for Arm 2 (reconstructed).** All 9 clean test weeks are
outside the 1-min checkpoints' reconstructed train and val sets.

**Written prediction:** at bisection Level 1 the model is asked to
interpolate frames 4 minutes apart. The 1-minute-trained checkpoints
trained on 1-minute frame pairs (displacement ≈ 1–2 km/min); Level-1
inputs involve 4× larger displacements. These models are expected to
degrade relative to Arm 1 at Level 1, and potentially at all levels
because Level 2 and Level 3 consume Level-1 outputs. Results are
reported without a pass/fail verdict.

### Arm 3 — 10-minute gap, 10-min-trained checkpoints, 3 seeds (EXPLORATORY, no acceptance rule)

**Models:** `checkpoints/clean_classical_s{1337,2024,7}/best.pt`.

**Inference:** direct prediction at t = k/10 for k = 1 … 9, calling
`_predict(model, i0, i2, t=k/10)` from `src/sattsr/infer/recursive.py`.

**Label: out-of-distribution.** These checkpoints trained at t=0.5
only. Performance at t≠0.5 is untested; degradation toward the
endpoints (t near 0 or 1) is expected. No acceptance rule applies.
Results are reported for reference and to inform a future training run
that explicitly randomises t.

---

## Data

### Caches

| Cache | Cadence | Grid | Day-dirs | Date range |
|---|---|---|---|---|
| `cache/goes19/` | 10-min | Regridded, lat 10–45°N, lon −105–−60°W, 0.04°/px | 47 | 2025-01-05 → 2026-02-10 |
| `cache/goes19_1min/` | 1-min | Same regridded grid | 57 | 2025-04-22 → 2026-10-21 |

Both caches are GOES-19 ABI Band 13 (10.3 µm, thermal IR) regridded
to the same `TargetGrid` defined in `configs/paper_classical.yaml`
(875 × 1125 pixels at ~4 km, Americas subregion). There is no sector
or grid mismatch between the two caches.

**Sector note:** both caches cover an Americas subregion of the GOES-19
Full Disk, not the Full Disk itself. Any result applies only to this
domain and cannot be assumed to generalise to other sectors, latitudes,
or sensors without further testing.

**Input and truth for all arms:** all frames — outer pair inputs and
intermediate ground truth — are drawn from `cache/goes19_1min/` only.
`cache/goes19/` is not used in scoring.

### Splits and leakage

Frozen manifest: `experiments/manifests/split_1min_v1.csv`
(20,018 test triplets, all `split=test`, GOES-19 only, 2-minute spans).

**Leakage check — Arm 1/3 10-min-trained checkpoints vs 1-min test weeks:**

| 1-min test week | s1337 | s2024 | s7 | Decision |
|---|---|---|---|---|
| (2025, 21) | train | train | train | **EXCLUDED — contaminated in all 3 seeds** |
| (2025, 51) | val | train | clean | **EXCLUDED — contaminated in ≥1 seed** |
| (2025, 29) | clean | clean | clean | ✓ used |
| (2025, 36) | clean | clean | clean | ✓ used |
| (2025, 42) | clean | clean | clean | ✓ used |
| (2026, 6) | clean | clean | clean | ✓ used |
| (2026, 12) | clean | clean | clean | ✓ used |
| (2026, 18) | clean | clean | clean | ✓ used |
| (2026, 26) | clean | clean | clean | ✓ used |
| (2026, 33) | clean | clean | clean | ✓ used |
| (2026, 42) | clean | clean | clean | ✓ used |

**Clean weeks used: 9 of 11.**

**Pre-registered secondary analysis — additional proximity exclusion:**
As a secondary analysis, results are also reported excluding any test
week within one ISO week of a week in any 10-minute seed's training set.
Training weeks (union of s1337, s2024, s7): (2025,2–4,6–8,10–11,
14–17,19,21,24–25,28,30,32,34,37–38,41,43,46–47,50–51),
(2026,7,10,20,22,25,27,29,34–35,37).

Applying the ±1-week buffer to the 9 clean weeks:

| Test week | Adjacent to any train week? | Retained? |
|---|---|---|
| (2025, 29) | (2025,28)=train, (2025,30)=train | **REMOVED by buffer** |
| (2025, 36) | (2025,37)=train | **REMOVED by buffer** |
| (2025, 42) | (2025,41)=train, (2025,43)=train | **REMOVED by buffer** |
| (2026, 6) | (2026,7)=train | **REMOVED by buffer** |
| (2026, 12) | none | ✓ retained |
| (2026, 18) | none | ✓ retained |
| (2026, 26) | none | ✓ retained |
| (2026, 33) | none | ✓ retained |
| (2026, 42) | none | ✓ retained |

The secondary analysis uses **5 of 9 clean weeks**: (2026,12),
(2026,18), (2026,26), (2026,33), (2026,42). With 5 weeks the bootstrap
is indicative only; results are reported but no pass/fail threshold
applies to the secondary analysis.

### Triplet construction — deterministic sampling rule

Outer pairs are formed from consecutive scans in `cache/goes19_1min/`:

1. For each calendar day present in a clean test week, list all `.npy`
   files in `cache/goes19_1min/<YYYYMMDD>/` in filename order
   (filenames encode HHMMSS; natural sort = chronological order).

2. Build outer pairs: for each scan at time t0, the scan at t0+N
   minutes (N=8 for Arms 1–2, N=10 for Arm 3) must exist in the same
   day's directory with timestamp within 0.5 minutes of t0+N. Pairs are
   formed with **stride 1** starting from the first scan of the day.

3. For each outer pair (i0, i2) and each intermediate step k:
   - Arm 1/2 (8-min gap): k=1…7, target time = t0 + k min
   - Arm 3 (10-min gap): k=1…9, target time = t0 + k min
   The ground-truth frame is the scan in `cache/goes19_1min/<day>/`
   with timestamp nearest to the target (within 0.5 minutes).

4. If no ground-truth scan exists within tolerance for any k in a pair,
   that entire outer pair is **skipped**; it is counted in a `skipped_pairs`
   field in the result JSON. Individual missing k within an otherwise
   valid pair are skipped individually and counted in `skipped_frames`.

5. No subsampling; every valid outer pair in every clean test week is
   scored.

**Expected outer pair counts (from cache read-only):**

| Test week | Cache day(s) | Scans | Expected outer pairs (8-min gap, upper bound) |
|---|---|---|---|
| (2025, 29) | 2025-07-17 | 120 | ≤ 112 |
| (2025, 36) | 2025-09-02 | 356 | ≤ 348 |
| (2025, 42) | 2025-10-17 | 481 | ≤ 473 |
| (2026, 6) | 2026-02-01, 2026-02-06 | 481 + 481 | ≤ 946 |
| (2026, 12) | 2026-03-20 | 241 | ≤ 233 |
| (2026, 18) | 2026-04-29 | 481 | ≤ 473 |
| (2026, 26) | 2026-06-22 | 421 | ≤ 413 |
| (2026, 33) | 2026-08-15 | 241 | ≤ 233 |
| (2026, 42) | 2026-10-16 | 241 | ≤ 233 |
| **Total** | | | **≤ 3,464 outer pairs; ≤ 24,248 (pair, k) entries** |

Upper bounds assume all scans form contiguous runs with no within-day
gaps; actual counts will be lower and are recorded in the result
document. The 10-minute outer pair counts (Arm 3) differ only by stride
(pairs need t0+10 min instead of t0+8 min).

---

## Pixel-level masking and fill

One mask is shared by the model and both baselines for every outer pair
(i0, i2):

**Step 1 — Fill:** before model inference and before baseline
computation, fill missing pixels (NaN / non-finite) in i0 and i2
using each frame's own finite mean. This is `fill_missing` from
`src/sattsr/data/radiometry.py`, the same function called inside
`_predict`. The filled arrays are what the model and both baselines
receive as inputs. This ensures all three methods operate on identical
input arrays.

**Step 2 — Valid-pixel mask:** a pixel position (r, c) is included in
the metric computation if and only if:
- i0[r, c] is finite **in the raw, unfilled frame** (before Step 1 fill), **and**
- i2[r, c] is finite **in the raw, unfilled frame** (before Step 1 fill), **and**
- truth[r, c, k] is finite **in the raw truth frame** for that specific k.

The mask is derived from the raw arrays before any fill is applied.
Pixels that were NaN in the original frames remain excluded from the
metric even though fill_missing replaces them with finite values in the
arrays passed to each method.

The mask is computed once per outer pair for the (i0, i2) part, then
intersected with the per-k truth mask. It is applied identically to the
model output, the linear baseline output, and the Farneback output for
every (pair, k).

This contract is verified by `tests/test_gap10_masking_harness.py`
(synthetic frames, planted NaN patch, known error, all 9 assertions pass).

**Step 3 — Frame-level filter:** a (pair, k) entry is included in the
aggregate statistics only if `valid_fraction ≥ 0.5`, where
`valid_fraction = count(valid pixels) / total pixels`. Entries that
fail this threshold are counted in `skipped_frames` in the result JSON.

---

## Baselines

**Linear:** bilinear temporal blend between the filled i0 and filled i2
at time t:

    linear(t) = (1 − t) × i0_filled + t × i2_filled

where t = k/8 (Arms 1–2) or k/10 (Arm 3).

**Farneback:** `farneback_warp(i0_filled, i2_filled, t)` from
`src/sattsr/eval/baselines.py`. This is the same function used in H1
and H1-1min. It estimates bidirectional flow using `farneback_flow`
from `src/sattsr/eval/motion.py`, scales each direction by t and (1−t)
respectively, warps both anchors toward the target time, and blends:

    warped_0 = remap(i0_filled, −t × flow_02)
    warped_2 = remap(i2_filled, −(1−t) × flow_20)
    farneback(t) = (1−t) × warped_0 + t × warped_2

Flow is recomputed from (i0_filled, i2_filled) for each outer pair;
the scaled flow field is not reused across k values.

Both baselines receive the same filled arrays as the model. Metrics are
computed over the shared valid-pixel mask defined above.

---

## Metrics and sign convention

**Sign convention:** all margins are reported as (baseline − model),
positive values meaning the model is better (lower error). This applies
to MAE and RMSE. For PSNR the convention is (model − baseline), positive
meaning the model is better (higher PSNR). The sign convention is stated
at the top of every result JSON.

**Primary:** mean absolute error (MAE) in Kelvin. Computed per valid
pixel, averaged over valid pixels in a frame, then:
- reported per bisection level (see below), and
- reported pooled over all (pair, k) entries in the clean test weeks.

Reported per seed.

**Secondary:** PSNR (dB) and RMSE (K), reported but not used in the
acceptance decision.

**Per-bisection-level breakdown (Arms 1 and 2):** results are reported
separately by level to make compounding visible:

| Level | Frames synthesized | Displacement relative to gap |
|---|---|---|
| Level 1 (direct midpoints of the 8-min pair) | +4 min | 8-min → 2 × 4-min pairs |
| Level 2 | +2 min, +6 min | 4-min → 2 × 2-min pairs |
| Level 3 | +1, +3, +5, +7 min | 2-min → 2 × 1-min pairs |

Level 3 frames are conditioned on Level-2 predictions (not on real
observations); any error compounds. Baselines are computed at the same
target times and do not compound.

---

## Acceptance rule (Arm 1 only)

**H2-gap10 passes if:**
the 10-min-trained model beats **both** baselines — linear **and**
Farneback — on pooled mean MAE, with the per-seed margin's
block-bootstrap interval clear of zero (interval entirely positive,
i.e. baseline − model > 0), **in at least 2 of 3 seeds**.

The two baseline comparisons (vs linear, vs Farneback) are assessed
separately. Four outcomes to report:

| Label | Condition |
|---|---|
| **Full pass** | Beats both linear and Farneback, ≥2/3 seeds each |
| Beats linear only | Beats linear ≥2/3 seeds; does not beat Farneback ≥2/3 seeds |
| Beats Farneback only | Beats Farneback ≥2/3 seeds; does not beat linear ≥2/3 seeds |
| Fail | Neither condition met |

No acceptance rule applies to Arms 2 or 3.

Intervals: percentile block bootstrap over ISO weeks (one block per
test week, 9 total). **With 9 test weeks the bootstrap is indicative
only, not a calibrated 95% interval**; this is stated in the result
document. The result is reported whatever it shows; there is no
stopping rule.

The secondary analysis (5-week buffer set) uses the same rule applied
to the 5 retained weeks only; with 5 blocks the bootstrap is
indicative only and no pass/fail threshold applies.

---

## Analysis

One JSON result file per seed per arm, written to `reports/h2_gap10/`:
`test_classical_gap10_{arm}_{seed}.json`. The same `scripts/paired_seeds.py`
used for H1-1min is applied over Arm 1 files. Each result file must
contain:

- `preregistration_sha256`: SHA-256 of the raw bytes of this
  pre-registration file (computed by the scoring script from the file on
  disk after the git-status clean check passes; equals the value stored
  in annotated tag `prereg-h2-gap10`).
- `preregistration_commit`: the git commit hash at which this file was
  committed.
- `checkpoint_sha256`: SHA-256 of `best.pt` for the checkpoint scored.
- `sign_convention`: `"positive = model better (baseline - model for MAE/RMSE, model - baseline for PSNR)"`.
- `skipped_pairs`, `skipped_frames`: counts as defined above.
- `n_outer_pairs`, `n_entries`: actual counts after all filters.

The scoring script must abort with a clear error message if
`git status docs/h2-gap10-preregistration.md` shows any uncommitted
change.

---

---

## Checkpoint SHA-256 audit (computed 2026-12-22)

Hashes computed with sha256sum on the current files. Recorded hashes are
from each checkpoint's H1/H1-prime result JSON
(`config.provenance.checkpoint_sha256`). A mismatch means the file on disk
differs from the one that produced the recorded result.

### Arm 1 and Arm 3 — 10-min-trained classical (clean_classical)

| Checkpoint | Recorded SHA-256 | Current SHA-256 | Match |
|---|---|---|---|
| `clean_classical_s1337/best.pt` | `f5c115b1bff91aaa81e456a7622f0892abcf9447dabc7b0981da697b2369dac9` | `f5c115b1bff91aaa81e456a7622f0892abcf9447dabc7b0981da697b2369dac9` | ✓ |
| `clean_classical_s2024/best.pt` | `470fc73ca862b76312f618b3923e0989e656baf7c17d5c435ebd1448fb75b00a` | `470fc73ca862b76312f618b3923e0989e656baf7c17d5c435ebd1448fb75b00a` | ✓ |
| `clean_classical_s7/best.pt`    | `c77f321fef6de34e76d58d6938a14273cdfa4db7e5c18196801ce90bb8626760` | `c77f321fef6de34e76d58d6938a14273cdfa4db7e5c18196801ce90bb8626760` | ✓ |

All three Arm 1/3 checkpoints are intact.

### Arm 2 — 1-min-trained classical (paper_classical_1min)

| Checkpoint | Recorded SHA-256 | Current SHA-256 | Match |
|---|---|---|---|
| `paper_classical_1min_s2024/best.pt` | `c3f0455248ad57dc60bc5c50601e27ed737203a860eadaecbbee62e7b64e085d` | `c3f0455248ad57dc60bc5c50601e27ed737203a860eadaecbbee62e7b64e085d` | ✓ |
| `paper_classical_1min_s7/best.pt`    | `05568a77e7d6123c87d5428eb6e2554a3ac6d2607e047ca016c63c0bba48ee44` | `05568a77e7d6123c87d5428eb6e2554a3ac6d2607e047ca016c63c0bba48ee44` | ✓ |
| `paper_classical_1min_s1337/best.pt` | `2a99e26d5d2a78f52604546b5b7b9b8ed89cff0b517aec7aae0ae9cf273cb40e` | `1dbf7e9ebc285e3503caf0e8acada4a8e68962aa88b8e0cdf42a81ad93b64f79` | **❌ MISMATCH — NOT SCORED** |

s1337 backup files (neither matches recorded hash):
- `best_ep5_backup.pt`: `c372c08ff0b2367ef0ff8a4ddf95aeefd44b72faaa96b35e7c29a528088502b2`
- `last.pt`: `dc920c169d31ffaaba636e9da2f6090fde81ce55d85b3b663dcafdd07da84e78`

Arm 2 is run on s2024 and s7 only.

## Limitations and caveats

1. **Noise floor:** ABI Band 13 NEdT is approximately 0.1 K (inferred
   from instrument specifications; not directly measured in this
   project). Model improvements smaller than this floor are
   indistinguishable from instrument noise.

2. **Bootstrap indicative only:** 9 test weeks (or 5 in the secondary
   analysis) is below the threshold for a calibrated 95%
   block-bootstrap interval. Intervals are reported but are wider and
   less reliable than those from H1'.

3. **Sector:** results apply only to the Americas subregion
   (lat 10–45°N, lon −105–−60°W) at ~4 km resolution. Generalisation
   to Full Disk, other sectors, or other sensors is not established.

4. **Arm 3 out-of-distribution:** the 10-min-trained models trained at
   t=0.5 only. Performance at t≠0.5 may degrade nonlinearly toward the
   endpoints.

5. **Leakage (week 2025,21):** excluded for all three 10-min seeds
   because those calendar days appear in every seed's training split.
   A clean replicate would require new checkpoints trained on a split
   that excludes that week.

6. **Compounding error (Level 3):** Level-3 frames are conditioned on
   Level-2 predictions, not on real observations. Performance at
   Level 3 reflects compounded model error and cannot be compared
   directly to a single-step interpolation result.

7. **Sparse cache:** `cache/goes19_1min/` holds only 1–2 days per
   calendar week (57 day-dirs over ~18 months). Results represent
   those specific days' atmospheric conditions; they are not a
   sample of the full seasonal cycle.

<!-- test edit -->