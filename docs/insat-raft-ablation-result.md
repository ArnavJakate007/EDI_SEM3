# INSAT RAFT-lite ablation: does "classical beats RAFT" hold cross-sensor?

**2026-12-06.** On GOES, `docs/h1prime-result.md` established H2' (classical optical
flow beats learned RAFT-lite, mean +1.05 dB PSNR, 3/3 seeds, 10/10 weeks in two of
three). Every INSAT result to date (v1, v2, the multi-seed replication) used the
classical arm only -- the architecture choice was carried over to INSAT by assumption,
never re-tested there. This closes that gap: a single-seed RAFT-lite fine-tune and
evaluation on the same INSAT v2 archive and split, directly comparable to the
already-published classical numbers.

## Setup

- **Starting checkpoint**: `checkpoints/clean_raft_s1337/best.pt` -- the GOES-trained
  RAFT-lite arm, the same role `clean_classical_s1337/best.pt` plays for the classical
  INSAT runs.
- **Config**: `experiments/configs/insat_raft_s1337.yaml` -- identical to
  `configs/insat.yaml` (50-day v2 archive, seed 1337, same split, same hyperparameters:
  10 epochs, lr 5e-5, head LR multiplier 10x, no frozen layers) except
  `model.flow_source: raft`. Not a hyperparameter search -- this test is about
  architecture choice alone, matching the classical run's recipe exactly.
- **Checkpoint**: `checkpoints/insat_raft_s1337/best.pt`. Val PSNR moved 30.70 -> 30.87
  dB over 10 epochs -- flatter than the classical arm's 30.89 -> 31.01 dB, an early
  signal in the same direction as the final result below.
- **Evaluation**: `reports/insat_raft_s1337_test.json`, same 378-triplet test split v2
  uses (`n_scored == n_available == 378`).

## Result

| method | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---:|---:|---:|---:|
| **classical (v2, corrected)** | **2.945** | **5.015** | **29.688** | **0.8363** |
| RAFT-lite (this ablation) | 2.996 | 5.089 | 29.550 | 0.8294 |
| farneback | 3.081 | 5.248 | 29.295 | 0.8219 |

Classical wins on every metric: +0.051 K MAE, +0.074 K RMSE, +0.138 dB PSNR, +0.0069
SSIM over RAFT-lite. Both learned arms beat Farneback, but by different margins --
classical's margin over Farneback (+0.39 dB PSNR) is noticeably wider than RAFT-lite's
(+0.26 dB PSNR).

**The GOES-established ordering holds cross-sensor.** The margin is much smaller here
(+0.14 dB) than on GOES's mesoscale replication (+1.05 dB mean), consistent with this
whole project's pattern of narrower margins under domain transfer, but the direction is
the same and the earlier assumption -- carrying classical flow to INSAT without
re-testing RAFT there -- is now confirmed rather than merely convenient.

## Honesty notes

- **Single seed, no confidence interval.** Unlike the GOES H2' result (3 seeds, block
  bootstrap) or the INSAT multi-seed replication (3 seeds) for H1/H2-INSAT, this
  ablation was not pre-registered or replicated across seeds -- it answers "does the
  GOES ordering hold at all," not "how reliably." A +0.14 dB margin on one seed is a
  weaker claim than the multi-seed results elsewhere in this project and should not be
  read as having the same statistical weight.
- Same test split, same hyperparameters as the classical v2 run -- the comparison is
  apples-to-apples on architecture alone, not confounded by data or tuning differences.
- No hyperparameter sweep was run for the RAFT arm specifically; it reuses the recipe
  tuned (informally) around the classical arm, which could modestly understate RAFT's
  ceiling. Not pursued further since the GOES result already found the same ordering
  under a proper multi-seed search.
