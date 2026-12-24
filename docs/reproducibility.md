# Reproducibility and evaluation integrity

## What you can check from this repository

| Level | Check | Possible from a clone? |
|---|---|---|
| 1 | README numbers match [docs/results/](results/README.md) | Yes |
| 2 | Summary means match the per-sample tables | Yes |
| 3 | The summaries match the original evaluation reports | Only by someone who holds the reports (not published) |
| 4 | Baseline errors recomputed from public NOAA data | Possible in principle; not yet tested by anyone |
| 5 | Model errors recomputed | **No.** Weights are not released |

Passing CI shows that the code builds and its tests pass. It does not independently reproduce the research results.

The evaluation reports are not tracked by git. Many of them record a git commit ending in `-dirty`, which means the working tree had uncommitted changes when they were written. The commit alone therefore does not pin the code that produced them.

## Evaluation integrity

- **Pre-registration.** Hypotheses and decision rules are written in `docs/*-preregistration.md` before the corresponding test data is scored.
- **Amendment.** The [H1′ pre-registration](h1prime-preregistration.md) was amended in commit 14818c58 on 2026-10-25 03:58 IST, before the first result file (2026-10-26), to register the compact model H4′. No H1′ or H2′ rule was changed.
- **Gap-10 pre-registration.** It is kept at the tagged revision `prereg-h2-gap10` (file `docs/h2-gap10-preregistration.md`), which is not on `main`. The tag records the file's SHA-256. No result for it is recorded here.
- **Frozen splits.** Test splits are frozen in SHA-256-stamped manifests.
- **Checkpoint audit.** Evaluation reports record the SHA-256 of the checkpoint scored.
- **Negative results** are kept. H1 was rejected and stays rejected.

### The seed-1337 one-minute checkpoint

The seed-1337 checkpoint of the 1-minute model was overwritten at 23:59 IST on 2026-12-21. This is consistent with a one-epoch smoke test writing to the default checkpoint folder; the cause is not proven. The recorded seed-1337 results stand as recorded but cannot be re-confirmed from the current file.

## Checkpoint hashes

Checkpoints are not released. To release one, upload its `best.pt` to a GitHub Release and publish the SHA-256.

| Checkpoint | Recorded SHA-256 | Current file |
|---|---|---|
| `paper_classical_1min_s1337/best.pt` | `2a99e26d…` | `1dbf7e9e…`, overwritten 2026-12-21 |
| `paper_classical_1min_s2024/best.pt` | `c3f04552…` | matches |
| `paper_classical_1min_s7/best.pt` | `05568a77…` | matches |
| `paper_himawari_s1337/best.pt` | `47349c7f…` | not checked |
| `paper_himawari_s2024/best.pt` | `1b574091…` | not checked |
| `paper_himawari_s7/best.pt` | `822c3a55…` | not checked |
| `clean_classical_s1337/best.pt` | `f5c115b1…` | matches |
| `clean_classical_s2024/best.pt` | `470fc73c…` | matches |
| `clean_classical_s7/best.pt` | `c77f321f…` | matches |
| `insat_multiseed_s1337/best.pt` | `8a7ad289…` | matches |
| `insat_multiseed_s2024/best.pt` | `bc5fce25…` | matches |
| `insat_multiseed_s7/best.pt` | `9015b0e1…` | matches |

The variance-head checkpoints (`var_s{1337,2024,7}/best.pt`) also match their recorded hashes; see the `checkpoint` field of the calibration runs in [docs/results/runs/](results/runs/).

## Data sources and terms

| Sensor | Cadence | Region | Use |
|---|---|---|---|
| GOES-19 ABI band 13 (10.3 µm) | 10 min and 1 min | Americas | Training and primary evaluation |
| Himawari-8 AHI band 13 | 10 min | Asia-Pacific | Exploratory retrain, not pre-registered |
| INSAT-3DR TIR1 | 30 min | Indian Ocean | Fine-tuning and case studies |

- GOES-19 is read from NOAA's public S3 bucket; no account is needed.
- INSAT-3DR needs a free [MOSDAC](https://mosdac.gov.in) account. Product `3RIMG_L1C_ASIA_MER`, DOI `10.19038/SAC/10/3RIMG_L1C_ASIA_MER`. Data Source MOSDAC/SAC/ISRO, https://mosdac.gov.in.
- Each product is subject to its agency's terms.

## Sensor noise

ABI band 13 noise-equivalent temperature difference is about 0.1 K. This is **inferred** from other infrared bands: the band 16 fact sheet gives 0.3 K as three times that of the other infrared bands, and band 13 is not documented separately. A model error of 0.14 K at 1-minute spacing is close to that level, so little headroom remains.
