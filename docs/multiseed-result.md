# Classical flow is worth +0.84 dB, and the analysis that said otherwise was wrong

Three seeds per arm, week-blocked splits, identical data and schedule. The seed
controls both weight initialisation and which weeks are held out, so the two sources
of run-to-run variance move together, which is the honest coupling: a result that
survives only one particular choice of held-out weeks is not a result.

## Result

| arm | seed 1337 | seed 2024 | seed 7 | mean | sd |
|---|---|---|---|---|---|
| classical flow | 41.31 | 41.50 | 39.70 | 40.837 | 0.989 |
| learned RAFT-lite | 40.62 | 40.84 | 38.54 | 40.000 | 1.269 |

Per-seed difference: **+0.69, +0.66, +1.16 dB**.

**Paired mean +0.837 dB, sd 0.280, 95% CI [+0.14, +1.53], t = 5.17 on 2 df, p = 0.036.**

Consistent with the +0.94 dB measured independently on a fixed test set by the
`evaluate` path, where the same two checkpoints scored 40.13 and 39.27 dB against a
shared Farneback baseline of 39.43.

## The analysis error, recorded because it nearly inverted the conclusion

The runner first reported **"NOT separable from seed noise"**: unpaired t = 0.90,
p = 0.419, pooled sd 1.609. That verdict was wrong, and the fault was in the analysis
rather than in the experiment.

The two arms are **paired by seed**. The same seed produces the same week split for
both, so every comparison is within-split. An unpaired test discards that structure
and charges the between-split variance against the effect. Pairing removes **83%** of
the variance: sd 1.609 unpaired against 0.280 paired.

The tell was visible before any arithmetic. Both arms have seed 7 as their worst run,
39.70 and 38.54. That is a hard set of held-out weeks, not an unstable model -- and
week-blocking is precisely what makes split difficulty this visible. An unpaired test
reads that shared difficulty as noise.

The general lesson: **a paired design requires a paired test**, and reporting the
unpaired number would have retracted a real effect.

## Limits

Three seeds, two degrees of freedom. The interval is wide and p sits just inside 0.05.
Five seeds is about two hours of compute and would tighten it materially; that should
be done before publication. Single sensor, 2,026 training triplets, 259 validation
triplets per split.

The spread across seeds -- about 1 dB on each arm -- is itself a finding worth
reporting: on this dataset, **which weeks are held out matters more than which flow
estimator is used**. Any single-split result in this literature, including the ones
this project published earlier in its own history, should be read with that in mind.
