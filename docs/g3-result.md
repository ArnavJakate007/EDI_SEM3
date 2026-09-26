# G3 result: both estimators land between the thresholds the rule anticipated

Measured against `g3-preregistration.md`, committed before any data was fetched.

**The pre-registered rule does not cover this outcome.** Physics fails clearly. The
CNN clears the 0.4 floor but not the 0.6 bar. The rule has rows for ">= 0.6" and for
"neither reaches 0.4" and nothing in between, so no branch is taken here. The numbers
and the gap are reported, and the decision is left open rather than assigned to
whichever row is closer.

## Data

19 days of GOES-19 `ABI-L1b-RadM` C13 at 1-minute cadence, two hours each, spanning
April 2025 to February 2026, across the western Atlantic, Gulf, Texas, Oklahoma,
Mexico and two winter cases. 16 carry deep convection, one is genuinely quiet, and one
was too short to use. Four days held out entirely: 2025-07-02, 2025-08-13, 2025-08-21,
2025-08-28. Days never cross the split.

## Noise ceiling: 0.999

Split-half reliability of `c_oracle` (odd vs even interior minutes) is 0.996 on every
stratum, giving an attainable ceiling of 0.999, stable across days (0.994-1.000). The
target is not the limitation and the thresholds read directly. The earlier r = 0.33
was a real estimator failure.

## Results on held-out days

| estimator | r, convective | r, rho>=1 | gain over mask |
|---|---|---|---|
| naive rate difference | 0.372 | 0.387 | 2.4% / 5.7% |
| physics: S0 only | 0.311 | 0.310 | 1.7% / 3.6% |
| physics: S0 + floor distance | 0.321 | 0.316 | 1.8% / 3.8% |
| physics: + S0 x distance | 0.345 | 0.330 | 1.8% / 4.1% |
| rate difference + floor distance | 0.392 | 0.408 | 2.7% / 6.4% |
| **CNN (3 seeds)** | **0.487** [0.459, 0.509] | **0.402** [0.380, 0.422] | 3.2% / 6.2% |

Linear rows on the flattened sample; the CNN and its matched linear baseline on
identical validity-masked pixels, where the same rate-difference estimator scores
0.372/0.387.

### Physics fails, and adds nothing to the rate difference

Every formulation of relaxation toward a tropopause floor lands at 0.31-0.35, below
the naive rate difference. Adding the floor distance to the rate difference moves r
from 0.372 to 0.392. Directly, `corr(floor distance, c_oracle) = -0.141`. Tropopause
relaxation does not explain the curvature at pixel scale, so the branch where N1 gets
a physically explainable estimator is closed.

### The CNN beats every pointwise estimator, and is still small

r = 0.487 against 0.372 for the best pointwise rival on the same pixels, so spatial
context does carry information that two rates per pixel do not. In absolute terms:

| stratum | chord | after mask | CNN gain | absolute | share of model error |
|---|---|---|---|---|---|
| convective | 1.567 K | 0.819 K | 3.2% | **0.026 K** | 1.4% |
| convective, rho>=1 | 1.636 K | 1.251 K | 6.2% | **0.078 K** | 4.2% |

On the best stratum the contribution is 0.078 K, about 4% of the model's 1.85 K error,
and that stratum is roughly a quarter of convective pixels, which are themselves a
minority of any scene.

## Four implementation faults found and corrected

Recorded because each produced a plausible wrong answer before it was caught.

1. NaN inputs at the regrid edges drove the training loss to NaN from the first epoch.
2. Input conditioning: curvature lives in inter-frame differences of a few kelvin
   between frames near 230 K, and dividing by a 30 K normaliser buried them. The four
   frames are handed over as differences as well as levels -- the same information in
   a basis a small network can use.
3. The patch builder let parcels clamp at the domain edge, fabricating trajectories.
   Target spread inflated from 5.26 K to 8.17 K and every correlation computed on it
   roughly halved. This one mattered most: the contaminated CNN figure was 0.238, and
   correcting it by naive scaling would have put it near 0.56, straddling the
   threshold. Validity is now tracked per parcel rather than trimmed by value, since
   an outlier filter would also remove genuine fast-evolving tops.
4. Validity applied to the correlation but not to the gain, so the two statistics
   described different pixel sets.

## Still outstanding

P4 from `g2-result.md` remains open. Across 96 probed slots from May 2025 to February
2026, exactly one day had a mesoscale sector on calm weather; even the November and
February cases carried deep convection. The quiet control has to come from CONUS
5-minute data, as the original pre-registration specified.
