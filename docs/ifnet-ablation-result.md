# IFNet ablation result: two-thirds of the parameters buy almost nothing

Pre-registered in `docs/ifnet-ablation-preregistration.md` before any arm trained;
judged by `scripts/ifnet_ablation.py`, validated on planted effects before it read a
real report.

## What was run

Nine arms -- `{width, depth, scales} x {1337, 2024, 7}` -- each changing one knob of the
control A0 (the `clean_classical_s{seed}` checkpoints), built from A0's own stored
effective config. All nine finished 40/40 epochs; every arm's train and test split
digests equal its control's; the only configuration differences are the knob and the
output directory. (The pairing gate first flagged six arms because A0 predates the
`ifnet_blocks` field and its config lacks it; the weights confirmed every flagged arm
has A0's four ResBlocks. The gate compared raw config dicts when it should have
resolved an absent field to its value at training time.)

Scored on **validation, never test**: `last.pt`, 160 triplets per seed spread over all
8 validation weeks, every arm on the identical triplets as its control. Baselines once
per seed with A0, arms model-only.

## Result

delta = 25% of A0's MAE margin over Farneback on these triplets
(0.0715 / 0.0780 / 0.0671 K, mean 0.0722) = **0.0181 K**. d is the arm's MAE minus
A0's; positive means the arm is worse.

| arm | total params | vs A0 | d per seed, K (1337 / 2024 / 7) | mean d | share of A0's advantage | verdict |
|---|---|---|---|---|---|---|
| width, 64 -> 32 ch | 408,560 | -64% | +0.0077 / +0.0029 / +0.0062 | +0.0056 | 7.8% | **non-inferior** |
| depth, 4 -> 2 ResBlocks | 682,640 | -39% | +0.0014 / +0.0036 / +0.0072 | +0.0041 | 5.7% | **non-inferior** |
| scales, [4,2,1] -> [2,1] | 804,555 | -29% | +0.0047 / -0.0025 / +0.0036 | +0.0019 | 2.6% | **non-inferior** |

A0 has 1,126,544 parameters. Per-seed intervals: `docs/ifnet-ablation-tables.md`.

**Secondary -- best.pt validation PSNR at selection, dB:**

| seed | A0 | width | depth | scales |
|---|---|---|---|---|
| 1337 | 39.825 | 39.796 | 39.828 | 39.813 |
| 2024 | 40.577 | 40.536 | 40.561 | 40.573 |
| 7 | 40.741 | 40.673 | 40.698 | 40.743 |

Primary and secondary agree: every reduction costs little or nothing.

## How to read it

**The reductions are measurably worse, and negligibly so.** Eight of the nine per-seed
intervals for d exclude zero on the positive side -- the smaller models really are
slightly worse -- and the ninth, the scales arm on seed 2024, excludes zero on the
other side: there the reduced model is measurably better. The largest mean cost, the
width arm's 0.0056 K, is 7.8% of the model's advantage over Farneback, against a
pre-registered tolerance of 25%. That is non-inferiority, not equivalence, and should
be cited as such.

**The headline is the width arm**: 64% fewer parameters -- 408,560 against 1,126,544 --
for 0.006 K of validation MAE. IFNet at 32 channels is 26% of its original size.

**It is consistent with the data-limited diagnosis.** No reduction is superior, so the
full model is not overfitting badly; but capacity is plainly not what limits it at
1,331-1,449 training triplets.

## What this does not show

- **It holds at this data scale only**, as pre-registered. The mesoscale archive will
  hold tens of thousands of triplets, where the removed capacity may matter; the claim
  is re-tested there before it is generalised.
- **Combined reductions were not tested.** Width, depth and scales were each cut alone;
  whether they compose is a new question needing its own pre-registration.
- **Latency and FLOPs were not measured.** Parameter count is a proxy for cost, not a
  measurement of it.
- **It changes nothing about H1'.** The replication tests the original A0 checkpoints, as
  pre-registered; substituting a smaller model chosen after this result would be
  selection.
