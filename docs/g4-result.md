# G4 result: incomplete -- the linear arm ran, the deciding arm did not

Written 2026-10-25, from the analysis output recorded in the session transcript (the
table below is copied from it, not reconstructed). Until now this result existed only
in conversation, and was described as a completed negative gate alongside G2 and G3.
**It is not complete**, and that description overstated it.

## What was run

`docs/g4-preregistration.md`: does multi-spectral input recover the growth-acceleration
signal (`c_oracle`) that 10.3 um alone cannot? Nine days of one-minute GOES-19
mesoscale, four channels regridded onto one box per day; 1,194,107 pixel rows; three
days held out (2025-08-28 M2, 2025-09-11 M1, 2025-12-18 M1); noise ceiling r <= 0.999.

**Linear estimator only**, held-out correlation with `c_oracle`:

| channel set | r, convective | gain | r, rho >= 1 | gain |
|---|---|---|---|---|
| C13 only (G3 control) | 0.373 | 2.4% | 0.408 | 6.7% |
| + C16 (13.3 um) | 0.378 | 2.5% | 0.413 | 6.9% |
| + C08 (6.2 um WV) | 0.380 | 2.5% | 0.414 | 6.9% |
| + C11 (8.4 um) | 0.383 | 2.5% | 0.412 | 7.0% |
| all + BTDs | **0.390** | 2.6% | 0.428 | 7.4% |

Three extra channels and their brightness-temperature differences add **+0.017** to the
linear estimator's correlation on convective pixels.

## Why that does not decide the gate

The pre-registration specified "the G3 pipeline unchanged, with the input widened". G3's
pipeline included a small CNN, which on C13 alone reached **r = 0.487** against the
linear probe's 0.372. G4's decision thresholds -- restore at >= 0.70, build at
0.55-0.70, stop below 0.55 -- sit above that CNN baseline, and the pre-registration
reads a result "at or below 0.487" as the extra channels carrying nothing.

The row above that matches G3 is its **linear** control (0.373), not its CNN. So the arm
the thresholds were written against was never run. Every linear number is below 0.55,
which points toward "stop" -- but that is the weaker estimator, and G3 showed the CNN
can beat it by 0.115 on the same pixels.

**What the linear result predicts:** if the CNN gained from extra channels what the
linear probe did, it would land near 0.50, still below 0.55, and the gate would close.
That is an extrapolation, not a measurement, and is recorded as one.

## Why it cannot simply be re-run

The four-channel cubes were deleted after the one-minute C13 frames were copied into
`cache/goes19_1min`, and the per-day box positions they were regridded onto were never
kept on disk. Those boxes were also placed with the approximate centre formula found
since to be 0.5-11 degrees wrong, so re-fetching C16/C08/C11 onto the same boxes would
reproduce that error.

## What completing it needs

1. Re-fetch all four channels for the nine G4 days with the current mesoscale fetcher
   (exact box centring, sector-move handling), into a new directory.
2. Re-run **both** arms -- linear and CNN -- on that data, so they are compared on
   identical pixels. The linear table above is kept as the original record.
3. Judge the CNN arm against the pre-registered thresholds.

Network-bound, about two hours at this machine's measured rate, then a small CNN.
Queued after the main mesoscale fetch.

## How to cite G4 until then

"A linear estimator gains +0.017 in correlation from three additional ABI channels;
the pre-registered CNN arm has not been run." Not "multi-spectral input does not help".
