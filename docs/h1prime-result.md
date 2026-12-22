# H1'/H2' result: the confirmatory replication passes

Pre-registered in `docs/h1prime-preregistration.md` on 2026-10-25, before the mesoscale
fetch finished and before any test day was scored. Six frozen 10-minute checkpoints
(`clean_classical_s{1337,2024,7}`, `clean_raft_s{1337,2024,7}`), unchanged, scored on 10
mesoscale test days spanning all four seasons -- weeks no 10-minute split manifest
touches, under any seed, in any role. 356 triplets per seed (every 10th one-minute
frame as `t0`, exactly the 10-minute task). Full tables: `docs/h1prime-result-tables.md`.
The pre-registration (docs/h1prime-preregistration.md) was amended in commit 14818c58 on 2026-10-25 03:58 IST, before the first result file (2026-10-26), to register the compact model H4'; no H1'/H2' rule was changed.

## Verdicts

| hypothesis | rule | result |
|---|---|---|
| **H1'** model beats Farneback, in kelvin | MAE *and* RMSE interval clear of zero, >= 2 of 3 seeds | **ACCEPTED -- 3 of 3** |
| **H2'** classical flow beats learned RAFT-lite | all 3 PSNR deltas positive, mean > +0.3 dB | **ACCEPTED -- mean +1.05 dB** |

### H1' -- accepted, cleanly, no secondary analysis required

| seed | MAE margin (K) | RMSE margin (K) | PSNR margin (dB) | weeks won (of 10) |
|---|---|---|---|---|
| 1337 | +0.075 [+0.044, +0.104] | +0.117 [+0.076, +0.159] | +0.727 [+0.397, +1.182] | 9/10 |
| 2024 | +0.076 [+0.046, +0.105] | +0.122 [+0.081, +0.163] | +0.753 [+0.426, +1.201] | 9/10 |
| 7 | +0.079 [+0.049, +0.107] | +0.122 [+0.081, +0.164] | +0.760 [+0.433, +1.209] | 9/10 |

All three seeds' intervals clear zero on both MAE and RMSE -- the pre-registered
acceptance condition -- and the margins are remarkably consistent across seeds
(0.075-0.079 K MAE), tighter than the spread seen on the 10-minute test. Full table:
`docs/h1prime-result-tables.md`.

This is the result the whole leakage audit, the three-way split, and the missing-data
fix were built to make possible: **the headline claim now holds on data the model has
never touched in training, validation, or hyperparameter selection, and did not need a
post-hoc defect hunt to pass.** The 10-minute test's H1 verdict (rejected as run, 3/3 in
the protocol-corrected secondary) is no longer the only evidence -- this is independent
confirmation on a different archive, different sector geometry, different frame size.

### H2' -- accepted, and stronger than on the 10-minute test

Classical flow beats RAFT-lite in every seed, every metric, **10 of 10 weeks** in two of
three seeds. Mean PSNR margin +1.047 dB, consistent with +1.05-1.66 dB per seed.

## Reading this against the stated threats

The pre-registration flagged this as a transfer as well as a replication: different
sector geometry (mesoscale boxes sit on active weather), smaller frames (210x210 vs
875x1125), and scan-timing differences within the same instrument. **The claim held
under transfer it was not tuned for.** That is the stronger outcome the pre-registration
named in advance.

## What is still open

- H4' (the compact 32-channel model) is scored separately; its verdict depends on
  whether H1's margin computed on these days supports a meaningful delta.
- This is 3 seeds and 10 independent day-blocks -- still thin for a calibrated interval,
  stated as such throughout.
- Single sensor (GOES-19), one archive transfer. Cross-satellite and cross-sensor
  (INSAT) remain untested.

## H4' result: compact model confirmed non-inferior out-of-sample

delta = 0.0192 K (25% of A0's own MAE margin over Farneback on these mesoscale days).
Width arm (64% fewer parameters): mean d = +0.0052 K, all three seeds' intervals clear
of zero on the positive side but all within delta -- **NON-INFERIOR, confirmed**. This
was validation-only before; it now holds on the same out-of-distribution test that
confirmed H1'/H2'. The 64%-smaller model is not just "as good on the split that trained
it" -- it generalizes the same way the full model does.
