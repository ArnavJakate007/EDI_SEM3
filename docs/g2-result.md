# G2 result: three criteria pass, one fails as specified

Measured against `g2-preregistration.md`, committed before any data was fetched.

**Verdict: amended, not passed.** P1-P3 pass decisively. P4 fails as literally
written, because the quiet-weather control it names could not be obtained. A
correctly specified null passes overwhelmingly, but substituting it after seeing the
data is exactly what the pre-registration forbids, so the gate is reported as amended
and the outstanding control is named below.

## Data

GOES-19 `ABI-L1b-RadM` sector M1, channel C13, 61 frames at 1-minute cadence,
2025-06-15 20:00-21:00 UTC, centred 35.0N 75.0W. Regridded to 0.04 deg (the trained
model's resolution, so the scale check compares like with like), 150x175 px, 95.3% of
pixels finite in every frame. Deep convection present and developing: minimum top
198.5 K, cold fraction below 235 K rising from 8.4% to 17.1% across the hour. Chained
per-minute displacement: median 0.24 px, p99 0.43 px, so path error stays small.

## Against the pass rule

| | Criterion | Threshold | Measured | |
|---|---|---|---|---|
| P1 | Capture, convective, rho>=1, 20-30 min | >= 20%, CI clear of 0 | **68.0%** / **76.3%**, CI [66.3,69.5] / [75.3,77.4] | PASS |
| P2 | Prevalence of the rho>=1 stratum | >= 2% of convective | **23.1%** / **23.7%** | PASS |
| P3 | Headroom vs the model's own error | >= 10% | **89-145%** after mask; 118-195% before | PASS |
| P4 | Quiet-scene capture below half convective | < 0.5 ratio | **0.89** / **0.88** | FAIL as specified |

P3 uses the current model's RMSE of about 1.85 K, inferred from its 38.16 dB. That is
a task-checklist number and is indicative only; it is not reused as evidence.

## The central result: what survives a visibility mask

Headroom measured against the linear chord overstates what a source term can claim,
because a learned visibility blend already absorbs most of that curvature. Fitting a
t-independent Super SloMo visibility ratio per pixel, off-midpoint, then scoring at
the midpoint:

| gap | stratum | chord | after mask | after quadratic | Sdot gain over mask |
|---|---|---|---|---|---|
| 20 | convective | 2.377 K | 1.157 K | 0.697 K | **39.8%** |
| 20 | convective, rho>=1 | 2.180 K | 1.646 K | 0.698 K | **57.6%** |
| 30 | convective | 3.645 K | 1.757 K | 0.871 K | **50.5%** |
| 30 | convective, rho>=1 | 3.601 K | 2.686 K | 0.852 K | **68.3%** |

Two things follow.

The mask absorbs 51% of the chord error on convective pixels generally, but only 25%
on the `rho>=1` stratum. The stratifier works, and it works on the margin over the
mask, not on capture. The pre-registration attached it to the wrong quantity.

The advantage grows with the gap, 39.8% to 50.5% overall and 57.6% to 68.3% on the
stratum. That is the INSAT argument in numbers: the longer the interval, the more a
source term is worth.

## Why P4 failed, and what is still owed

The pre-registered quiet-weather control was to come from CONUS 5-minute data.
Neither mesoscale sector was usable as a null: M1 sat on Atlantic convection, M2 on
Oklahoma convection (minimum 211 K, 7% below 235 K). Sector placement follows active
weather, exactly as anticipated. The substitute used here, warm pixels inside the
storm sector, is not a no-signal control: those pixels carry genuine smooth thermal
evolution, so a quadratic fits them legitimately.

A correctly specified null, trajectories with exactly zero curvature plus noise at the
residual level, gives apparent capture of **-5.1%** at 20 min and **-3.2%** at 30 min,
against 70.7% and 76.1% on real convective data. The quadratic does not manufacture
capture from noise.

One earlier control was discarded as invalid rather than reported: permuting interior
time labels barely moved capture, but with an all-positive `t(1-t)` basis the fitted
coefficient is close to a weighted mean of the interior deviations and so is nearly
permutation-invariant by construction. The test was uninformative, not damning.

**Outstanding:** a genuine quiet-weather 1-minute sequence, to close P4 as written.

## What this licenses, and what it does not

Supported: a source term improves interpolation accuracy, the gain survives a
visibility mask, and it concentrates where predicted.

Not supported: that `Sdot` measures convective growth acceleration. Clear pixels gain
comparably in relative terms, so G2 shows the term captures smooth curvature, not that
the curvature is convective physics. The physical reading of `Sdot` rests entirely on
validation against an independent instrument, which is what N4 is for.

## Consequence for the architecture

The visibility blend must take the t-independent Super SloMo form. A free mask absorbs
51-75% of exactly the signal the source term exists to carry, and the ablation would
then read as "no benefit" for the wrong reason.
