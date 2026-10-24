# Pre-registration: does IFNet's capacity earn its keep?

Written before any ablation arm is trained. IFNet carries 965,967 of the classical
model's 1,126,544 parameters -- 86% -- and has never been ablated: only the refiner
(14%) and the flow source have been. Its depth is not even configurable; four
ResBlocks per IFBlock are hard-coded.

## Why this question, now

The model is data-limited: 1,331-1,449 training triplets per seed, seed spread larger
than most effects measured. In that regime extra capacity is as likely to overfit as to
help, so the answer is not obvious in either direction -- the condition under which an
experiment is worth running. Every outcome below is informative.

## Arms

One knob changed per arm; everything else identical to the control.

| arm | change | total params | IFNet params |
|---|---|---|---|
| A0 control | -- (the existing `clean_classical_s{seed}` checkpoints, not retrained) | 1,126,544 | 965,967 |
| A1 width | `base_channels` 64 -> 32 | 408,560 | 247,983 |
| A2 depth | ResBlocks per IFBlock 4 -> 2 | 682,640 (computed) | 522,063 |
| A3 scales | `scales` [4,2,1] -> [2,1] | 804,555 | 643,978 |

Same config as A0 (`configs/paper_classical.yaml`), same three seeds (1337, 2024, 7),
same per-seed stratified week-blocked split, 40 epochs, same loss weights and schedule.
Every arm's checkpoint records its split digests; an arm whose train/test digests
differ from A0's for the same seed is excluded, not re-split. A2's parameter count is
recomputed once the depth knob exists, and the knob must reproduce A0 exactly at its
default (strict load of the existing checkpoints, bit-identical outputs) before any
A2 run starts.

## Evaluation: validation, never test

This is a capacity choice -- model selection -- so it is decided on **validation**.
The 10-minute test split stays out of it entirely; it has already carried H1 and been
inspected in detail.

- **Primary: `last.pt`**, the epoch-40 weights, scored on 160 validation triplets per
  seed (spread evenly, all 8 validation weeks covered, as on test). Every arm trained
  exactly the same number of epochs, so no arm benefits from choosing its best epoch on
  the split that then scores it. Overfitting is part of the question, and `last.pt`
  keeps it visible.
- **Secondary: the validation PSNR recorded in each `best.pt`** at selection time, over
  the full validation split. It costs nothing to read and is the conventional number.
  If primary and secondary disagree, the disagreement is reported as the finding.
- Paired per seed on identical validation triplets, MAE in kelvin primary, RMSE and
  PSNR reported, week-block bootstrap.
- Baselines do not depend on the arm, so Farneback and linear are scored once per seed,
  with A0; A1-A3 are scored model-only on the same triplets. Twelve evaluations in all,
  about two hours.
- All arms are scored with the current pipeline, including the `fill_missing` fix, so
  missing data reaches every arm identically. Seed 1337's validation split contains the
  degraded 2025-04-10 frames; under the fixed pipeline they no longer favour any arm.

## Hypotheses and decision rule

For each arm Ak, d_k = paired MAE of Ak minus A0, per seed (positive = Ak worse).

The margin is set by the model's own advantage, computed on the same validation
triplets at analysis time, so no test information enters it: **delta = 25% of A0's
paired MAE margin over Farneback**, averaged over seeds.

| outcome | rule | reading |
|---|---|---|
| **non-inferior** | mean d_k < delta, and no seed's d_k > 2 delta | Ak keeps at least ~75% of the advantage at a fraction of the parameters: an efficiency result |
| **inferior** | mean d_k >= delta | the capacity Ak removed was earning its keep |
| **superior** | d_k < 0 in all 3 seeds | smaller is better: A0 overfits at this data scale |

Three seeds cannot support a p-value worth stating; the rule is per-seed consistency
plus a practical margin, as for H1 and H2.

## Stated in advance

- **This answers the question at this data scale only.** The one-minute mesoscale
  archive is being fetched; a capacity that overfits 1,400 triplets may be needed at
  tens of thousands. A non-inferior or superior result here is a claim about the
  current regime, and is re-tested on the larger archive before it is generalised.
- **Order is seed-major** (all arms for 1337, then 2024, then 7), so a partial sweep
  is still paired. Cost ~28 minutes per run, ~4.2 hours for nine.
- **The `val_fraction` defect is not fixed first.** Fixing it changes the splits, and
  the arms must share A0's split to be paired. It is fixed after this sweep.

## Addendum, written while the arms train and before any is scored

Writing the decision code exposed a case the rule above does not define: mean d_k
under delta, but one seed's d_k above 2 delta. That is neither non-inferior (which
requires every seed within 2 delta) nor inferior (which requires the mean at or above
delta). It is reported as **inconclusive**, not assigned to whichever neighbouring label
reads better. The other verdicts are unchanged; `superior` is checked first, since an arm
better in every seed also satisfies non-inferiority.

`scripts/ifnet_ablation.py` implements the rule and was validated on planted effects --
superior, non-inferior, inferior, inconclusive, a missing seed, and arms scored on
different triplets -- in `tests/test_ifnet_ablation.py` before it read a real report.
