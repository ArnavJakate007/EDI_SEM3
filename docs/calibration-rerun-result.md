# Result: Calibration Rerun

Pre-registration: `docs/calibration-rerun-preregistration.md`  
Scored: 2026-12-21  
Script: `scripts/calibration_eval.py`

## Verdict

**REPLICATES** — 2 of 3 seeds calibrated under the pre-registered rule.

Pre-registered rule: a seed is **calibrated** if z-spread ∈ [0.90, 1.10] **and**
calibration error < 0.20 K (all pixels). The result **replicates** if at least 2 of
3 seeds are calibrated.

## Per-Seed Results (all pixels, 160 test triplets each)

| Seed | Cal. error (K) | z-spread | Calibrated? |
|------|---------------|----------|-------------|
| 1337 | 0.106 | 0.891 | ✗ (z just below 0.90) |
| 2024 | 0.060 | 0.957 | ✓ |
| 7    | 0.065 | 0.989 | ✓ |

Seed 1337's z-spread of 0.891 is 0.009 below the lower boundary of the band. Its
calibration error (0.106 K) is well within the 0.20 K limit; the slight overconfidence
(predicted σ systematically above observed RMSE) is the only failure. Seeds 2024 and 7
pass both criteria cleanly.

## Convective Stratum (truth < 235 K)

Reported without thresholds per pre-registration (the original was already slightly
overconfident at 1.127 in this stratum).

| Seed | Cal. error (K) | z-spread |
|------|---------------|----------|
| 1337 | 0.198 | 0.856 |
| 2024 | 0.305 | 0.905 |
| 7    | 0.216 | 1.018 |

The convective stratum is harder to calibrate — higher errors and more spread in
z-spread — consistent with the original's finding. Seed 7 is the best-calibrated
in this stratum (z = 1.018).

## Clean-Input Subset

Triplets where all three input frames are 100% finite (no fill values). The variance
head was never trained on degraded inputs.

| Seed | Cal. error (K) | z-spread |
|------|---------------|----------|
| 1337 | 0.106 | 0.891 |
| 2024 | 0.091 | 0.951 |
| 7    | 0.066 | 0.989 |

All test triplets for seeds 1337 and 7 are clean-input; seed 2024 has a small
difference (0.060 → 0.091 K), consistent with slightly degraded inputs in a few
triplets.

## Cost of NLL Training vs A0

Paired MAE and PSNR on identical test triplets. This replaces the previously
withdrawn 0.94 dB figure that compared against a leaked number.

| Seed | ΔMAE (K) | ΔPSNR (dB) |
|------|----------|------------|
| 1337 | +0.007   | −0.08      |
| 2024 | +0.010   | −0.12      |
| 7    | +0.010   | −0.14      |

The NLL training objective imposes a negligible reconstruction cost: mean ΔMAE
≈ +0.009 K, mean ΔPSNR ≈ −0.11 dB across the three seeds.

## Notes

- Subsample: every 4th pixel in each direction (1/16 of all pixels, ~9.9M pixels
  per seed for the all-pixels stratum).
- Split: each seed's own frozen week-blocked stratified test split (160 triplets, source: `reports/calibration/cal_s{seed}.json → n_triplets`). Note: `reports/calibration_rerun/var_s{seed}.json` has n_samples 468/374/450 because that run evaluates the variance head (var_ checkpoints) on a different test split — it is a separate experiment from the z-spread calibration check.
- Neither the variance arms nor any evaluation choice touched this split before
  scoring.
- Multiplicity: this is a third question asked of the 10-minute test split, beside
  H1′ and H2. Stated in the pre-registration.
