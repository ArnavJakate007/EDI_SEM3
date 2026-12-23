# README redesign: Phase 2 plan

- **Date:** 2026-12-23 (revision 2)
- **Based on:** [README_REDESIGN_AUDIT.md](README_REDESIGN_AUDIT.md), commit `481f2e7`, plus the factual fixes in PR #14
- **Status:** for review. No asset has been generated and no README content has been restructured.
- **Assumption:** implementation starts after PR #14 is merged.

## 0. What changed in revision 2

| Change | Reason |
|---|---|
| Title clarification added (section 3.1) | Owner review |
| All INSAT imagery held (section 12) | MOSDAC terms; permission not yet confirmed |
| Percentile defined as nearest-rank; two selected cases changed (section 10) | Revision 1 did not define it precisely. No figure had been rendered or viewed |
| Dashboard screenshots move from an INSAT run to a GOES-19 run | Follows the INSAT hold |
| Exact result values, diagram specifications, status map and verification levels added | Needed to review the plan without local files |

## 1. Decisions in force

| Topic | Decision |
|---|---|
| Result summaries | Compact, traceable aggregates under `docs/results/` |
| Title | Keep "Cross-Sensor…", with the sensor-adapted clarification |
| Figure cases | Median and 90th percentile of SatTSR per-sample MAE, fixed in advance |
| Fani / `insat_v4` | Not evidence for the pre-registered INSAT experiments; exploratory only |
| INSAT imagery | Held until permissions are confirmed |
| `/dashboard` 404 | Separate application bug-fix task |
| License | None added until ownership and licensing are confirmed |
| H2-gap10 pre-registration | Cite tag `prereg-h2-gap10` as a tagged revision that is not on `main` |
| Authors and year | Placeholders until confirmed |
| Landing page | Issue #15; not modified here |

## 2. Integrity rules, as acceptance checks

1. Each number appears in `docs/results/` or in a named `docs/` result file.
2. Each image that looks like satellite data is satellite data or model output, and says which.
3. Every synthetic frame carries a visible "synthetic" label inside the image.
4. Schematics say "schematic" inside the image.
5. Split, sample count, seed and status travel with every result.
6. Baseline and model results are never merged into one series or one unlabelled column.
7. Negative results stay visible, not inside a collapsed block.
8. No "calibrated" claim from single-seed numbers. No "cross-sensor generalisation" claim. No Himawari pre-training or INSAT-3DS evaluation claim.
9. Passing CI is never presented as reproducing a research result.

## 3. README structure

Target: about 250 lines.

### 3.1 Hero

> # SatTSR
> **Cross-Sensor Temporal Super-Resolution for Geostationary Thermal-Infrared Imagery**
>
> A sensor-adapted temporal super-resolution framework evaluated across GOES-19, Himawari-8 and INSAT-3DR, with models trained or fine-tuned for individual sensor domains rather than a single universal cross-sensor model.
>
> Synthesises the thermal-infrared frame between two real satellite scans, and marks it as synthetic.
>
> On held-out 1-minute GOES-19 data, mean PSNR is +2.59 dB above linear interpolation (pre-registered; three seeds recorded, one checkpoint since overwritten). The absolute gain is small: 0.05 K MAE.

Then asset A, the CI badge (the only badge) and links: Results · Quickstart · Documentation · Limitations.

### 3.2 Sections

| # | Section | Content | Asset |
|---|---|---|---|
| 2 | The problem | Scans are periodic, so change between them is not observed. GOES-19 full disk every 10 min; the INSAT-3DR data used here every 30 min. No claim of operational impact | B |
| 3 | Proposed solution | Farneback motion estimate; a small network corrects and blends; output flagged `synthetic=1`. Not an observation and not a warning product | — |
| 4 | Research gap and motivation | Question: does a learned correction on classical flow beat strong simple baselines, under rules fixed before scoring? Only citations already in `docs/paper/`, each checked. No "first" or "novel" | — |
| 5 | System architecture | Diagram plus a table: component, input, output, code path | C |
| 6 | Model architecture | Per component: purpose, inputs, operation, outputs. Classical variant first | D |
| 7 | Methodology | Nine stages (section 8.3) | E |
| 8 | Results and evaluation | Order and status labels in section 4 | F, G |
| 9 | Dashboard preview | Screenshots from a GOES-19 run; only visible features described | H |
| 10 | Installation and quickstart | Three labelled paths, each tested in a fresh clone first (below) | — |
| 11 | Repository structure | Fifteen-line tree | — |
| 12 | Documentation and research resources | Table of links | — |
| 13 | Limitations and future work | List below | — |
| 14 | Citation and acknowledgements | Below | — |

**Quickstart paths**

| Path | Needs | Runs the model? |
|---|---|---|
| Tests | Python 3.11+ | No trained weights |
| Synthetic demo | nothing | **No.** Linear blend of random noise |
| Real data | downloaded data **and weights, which are not released** | Only for someone who holds or trains a checkpoint |

Server command: `uvicorn web.app:app`, with a note that `/dashboard` must currently be reached from the landing page.

**Limitations:** weights and reports not released; s1337 1-minute checkpoint unverifiable; one GOES-19 mesoscale sector; 1-minute test set has no cyclonic scenes, 50 growing-cooling cases and no vigorous ones; 9-frame densification and 7.5-minute output never validated; single band; heuristic event categories; no operational validation.

**Citation**

```text
[Author names]. (2026 — to be confirmed).
Cross-Sensor Temporal Super-Resolution for Geostationary Thermal-Infrared Imagery.
SatTSR. GitHub repository.
```

Acknowledgements: built-versus-reused table (RIFE/IFNet, OpenCV); NOAA, JMA and MOSDAC/ISRO data, with the MOSDAC DOI and credit line from section 12. No project DOI and no license statement.

## 4. Status of every study, and where it appears

| Status | Meaning |
|---|---|
| Confirmatory | rule registered before test data was scored |
| Secondary | post-hoc or protocol-corrected; does not change a verdict |
| Exploratory | not pre-registered |
| Negative | rejected, or a baseline or variant that did worse |
| Incomplete | not finished |

| Study | Status | README subsection |
|---|---|---|
| H1-1min, H2-1min | Confirmatory, accepted (s1337 unverifiable) | 8.a Main results |
| H1′, H2′, H4′ | Confirmatory, accepted | 8.a Main results |
| H1-INSAT, H2-INSAT, INSAT RAFT ablation | Confirmatory, accepted | 8.b Second sensor |
| Calibration rerun | Confirmatory, replicates 2 of 3 | 8.c Uncertainty |
| H2 (classical vs RAFT-lite) | Confirmatory, accepted | 8.a Main results |
| **H1** (original) | **Negative: rejected 1 of 3** | 8.d What did not work |
| H1 protocol-corrected re-run (3 of 3) | Secondary | 8.d, directly under H1, labelled as not changing the verdict |
| RAFT-lite variant, TV-L1 | Negative | 8.d |
| G2 (amended, P4 failed), G3 (undecided), G4 (incomplete) | Negative / incomplete | 8.d |
| Himawari-8 retrain | Exploratory | 8.e Exploratory |
| `insat_v4`, including Fani | Exploratory, single seed | 8.e Exploratory, text only |

## 5. Exact values to be published

Positive margin means the model is better.

### 5.1 H1-1min and H2-1min (3,273 test triplets, 11 weeks)

Source: `docs/h1-1min-result.md`; `reports/h1_1min/`.

| Seed | MAE model / linear / Farneback (K) | PSNR margin vs linear (dB) | PSNR margin vs Farneback (dB) | Checkpoint |
|---|---|---|---|---|
| 1337 | 0.1411 / 0.1900 / 0.3313 | +2.535 | +7.447 | **overwritten** |
| 2024 | 0.1389 / 0.1900 / 0.3313 | +2.670 | +7.582 | match |
| 7 | 0.1411 / 0.1900 / 0.3313 | +2.576 | +7.488 | match |

RMSE: model 0.2358 / 0.2320 / 0.2342; linear 0.3297; Farneback 0.5551. The result document states these without confidence intervals.

### 5.2 H1′ (356 mesoscale triplets, 10 weeks)

Source: `docs/h1prime-result.md`, `docs/tvl1-baseline-result.md`.

| Seed | MAE margin vs Farneback (K) | PSNR margin (dB) | Weeks won |
|---|---|---|---|
| 1337 | +0.075 [+0.044, +0.104] | +0.727 | 9/10 |
| 2024 | +0.076 [+0.046, +0.105] | +0.753 | 9/10 |
| 7 | +0.079 [+0.049, +0.107] | +0.760 | 9/10 |

MAE: linear 1.5748, Farneback 0.9486, TV-L1 1.8699 K. H2′: mean +1.05 dB. H4′: the 408,560-parameter model is non-inferior to the 1,126,544-parameter model (mean difference +0.0052 K against a margin of 0.0192 K).

### 5.3 H1 and H2 (original 10-minute test, 160 triplets per seed)

Source: `docs/test-result.md`.

| Seed | H1 MAE margin, as run (K) | Secondary, protocol-corrected (K) |
|---|---|---|
| 1337 | +0.081 [+0.066, +0.095] | +0.081 |
| 2024 | −0.060 [−0.252, +0.089] | +0.073 |
| 7 | +0.007 [−0.144, +0.071] | +0.076 |

Verdict: **H1 rejected (1 of 3)**. H2: accepted, mean +1.24 dB.

### 5.4 INSAT-3DR (10 test days per seed)

Source: `docs/insat-multiseed-result.md`, `docs/insat-raft-multiseed-result.md`.

| Seed | n | H1-INSAT MAE margin vs Farneback (K) | H2-INSAT PSNR margin vs zero-shot (dB) | RAFT ablation PSNR margin (dB) |
|---|---|---|---|---|
| 7 | 403 | +0.107 [+0.078, +0.135] | +0.403 | +0.221 |
| 1337 | 378 | +0.123 [+0.096, +0.154] | +0.384 | +0.107 |
| 2024 | 386 | +0.112 [+0.083, +0.142] | +0.404 | +0.137 |

H2-INSAT mean +0.397 dB. RAFT ablation mean +0.155 dB.

### 5.5 Uncertainty (160 test triplets per seed)

Source: `docs/calibration-rerun-result.md`. Rule: z-spread in [0.90, 1.10] **and** calibration error below 0.20 K.

| Seed | Calibration error (K) | z-spread | Passes |
|---|---|---|---|
| 1337 | 0.106 | 0.891 | no |
| 2024 | 0.060 | 0.957 | yes |
| 7 | 0.065 | 0.989 | yes |

In the convective stratum (reported without thresholds) errors are 0.198, 0.305 and 0.216 K.

### 5.6 Exploratory

| Study | Values | Source |
|---|---|---|
| Himawari-8 retrain | n = 188 / 181 / 215; MAE margin vs Farneback +0.084 / +0.072 / +0.072 K; PSNR +0.634 / +0.515 / +0.536 dB (s1337, s2024, s7) | `docs/himawari-sweep-result.md` |
| `insat_v4`, one seed, 1,821 triplets | MAE model 1.946, linear 2.356, Farneback 1.948 K: model about equal to Farneback | `reports/insat_v4_test.json` |

## 6. Content moved out of the README

| Current README content | New location |
|---|---|
| Checkpoint hash table, s1337 incident, evaluation-integrity detail | `docs/reproducibility.md` |
| Per-seed tables | `docs/results/README.md` |
| Glossary | `docs/glossary.md` |
| Full command reference | `scripts/README.md` |

Nothing is deleted and no existing file is moved or renamed. The `Model weights` heading stays because text links to that anchor.

## 7. Visual design system

| Token | Value | Use |
|---|---|---|
| Background | `#101D2B` | self-contained card, readable in light and dark themes |
| Panel | `#183D52` | blocks |
| SatTSR | `#43C4C1` | model path and series |
| Baseline | `#F0A65B` | Farneback |
| Neutral | `#E7EDF2` | text, frames |
| Secondary | `#8FA5B5` | captions; linear series |

SVG: `viewBox` width 880, minimum font size 14, system fonts, `<title>` and `<desc>`, no external references. Optional paths are dashed as well as coloured. Series are directly labelled.

## 8. Diagram specifications

### 8.1 C — system architecture (`system.svg`)

| Stage | Nodes | Code |
|---|---|---|
| Inputs | GOES-19 ABI B13; Himawari-8 AHI B13; INSAT-3DR TIR1 | — |
| Ingest | sensor readers → cached brightness-temperature frames (K) | `io/`, `data/` |
| Training path | triplets → block split and manifest → training → checkpoint | `data/`, `train/`, `losses/` |
| Inference path | fill missing → tile → normalise → flow → model → reassemble; recursive densify (dashed) | `infer/` |
| Output | NetCDF with `synthetic=1`, optional variance (dashed), `manifest.json` | `io/writer.py` |
| Consumers | evaluation against linear, Farneback, TV-L1; FastAPI → React dashboard | `eval/`, `web/app.py` |

Edges: checkpoint → inference path; output → both consumers.

### 8.2 D — model architecture (`model.svg`)

| Node | Shape and parameters | Edges |
|---|---|---|
| I₀, I₂ | 1×H×W each, scaled to 0–1 | to flow and to every warp |
| Farneback, both directions | no learned weights | F₀→₂, F₂→₀ |
| RAFT-lite (dashed, "rejected arm") | 430,730 parameters | alternative to Farneback |
| Linear-motion scaling | F_t→0 = −t·F₀→₂; F_t→2 = −(1−t)·F₂→₀ | 4×H×W flow |
| IFBlock ×3, scales 4 → 2 → 1 | 8 input channels, base width 64, 4 residual blocks; adds 4 flow and 1 mask correction; IFNet total 965,967 | warps re-read I₀ and I₂ each stage |
| Fusion | M = σ(m)·W₀ + (1−σ(m))·W₂ | to refiner and to the output sum |
| RefineNet | U-Net, 2 levels, width 32, 7 input channels; 160,577 parameters | residual 0.5·tanh(r) |
| Output | Î = clip(M + residual, 0, 1) | — |
| Variance head (dashed) | same 7 channels; 8,193 parameters; log σ² in [−14, 1]; σ_K = 150·e^(s/2) | optional output |

Classical total: 1,126,544. Note on the diagram: the code default is `flow_source="raft"`; all headline results use `"classical"`.

### 8.3 E — methodology (`methodology.svg`)

Flow: data → triplets → block split → frozen manifest → **pre-registration committed** → train, select on validation → score test → apply the rule → accept or reject → post-hoc analyses, marked secondary. A dashed bypass shows exploratory studies that skip registration. The rejected H1 is drawn as an outcome.

| # | Stage | Equation or rule |
|---|---|---|
| 1 | Acquisition | GOES-19 B13, Himawari-8 B13, INSAT-3DR TIR1 |
| 2 | Normalisation | x = clip((T − 180 K) / 150 K, 0, 1); at inference missing values are first filled with the field mean |
| 3 | Triplets | frames at t, t+Δ, t+2Δ; the middle one is the target |
| 4 | Split | whole weeks or days; frozen manifests |
| 5 | Flow initialisation | as in 8.2 |
| 6 | Interpolation | as in 8.2 |
| 7 | Training objective | L = L_charb + 0.25·(1 − SSIM) + 0.05·L_smooth + 0.10·\|W₀ − W₂\| + 0.05·L_rad; Gaussian NLL replaces L_charb with the variance head |
| 8 | Inference and export | 256 px tiles, 32 px overlap; CF-1.8 NetCDF |
| 9 | Evaluation and decision | MAE, RMSE, PSNR (range 150 K), SSIM; block bootstrap; rule applied as registered |

B (`temporal-gap.svg`, 880×260) is a timeline with observed scans and unobserved intervals at 10 and 30 minutes, labelled "schematic", with no satellite-like imagery.

## 9. Figure specifications

| ID | File (`docs/figures/`) | Content | Data | Alt text (draft) |
|---|---|---|---|---|
| A | `hero.png` | input, **synthetic** middle, input, with times | H1′ median case | "Two observed GOES-19 infrared frames with a synthesised frame between them, labelled synthetic" |
| F1 | `comparison-goes-10min.png` | both H1′ cases | `clean_classical_s1337` | "Ground truth and three reconstructions of held-out frames with absolute error maps" |
| F2 | `comparison-goes-1min.png` | both 1-minute cases | `paper_classical_1min_s2024` | as F1, 1-minute |
| F3 | `comparison-insat.png` | **held** | `insat_multiseed_s1337` | — |
| F4 | `uncertainty.png` | truth, synthesis, predicted σ, absolute error; both cases | `var_s1337` | "Predicted uncertainty beside actual error for held-out frames" |
| G1 | `margins.png` | per-seed MAE margins over Farneback with a zero line, one panel each for H1, H1′, H1-INSAT and H1-1min | section 5 | "Per-seed error margins; the original H1 crosses zero and was rejected" |
| G2 | `mae.png` | MAE of linear, Farneback and SatTSR; panels for 1-minute and H1′; y from zero | section 5 | "Mean absolute error in kelvin for model and baselines" |
| H | `dashboard-*.png` | dashboard views of a GOES-19 hold-out run | run made with the existing `sattsr infer --holdout` | "SatTSR dashboard showing observed and synthesised GOES-19 frames" |

**Layout of F1–F3, per case.** Row 1: input t−Δ, input t+Δ, truth, linear, Farneback, SatTSR. Row 2: absolute error under each of the three methods, then the difference |error Farneback| − |error SatTSR|. MAE of all three methods is printed with each case. Brightness temperature uses inverted grey with a K colour bar; the three error maps share one range; the difference map is centred on zero; missing pixels get a distinct colour. **No range is chosen to exaggerate differences.** GOES mesoscale frames here are 210×210 px and are shown without interpolation.

G1 shows intervals for H1, H1′ and H1-INSAT. H1-1min is shown as points, because its result document states no intervals.

H does not screenshot the landing page, which contains INSAT imagery. The capture script navigates to the dashboard, selects the GOES run, then captures. The Motion and Confidence tabs are shown only if that run has the data.

**Generators**

| Script | Makes | Notes |
|---|---|---|
| `scripts/export_result_summaries.py` | `docs/results/` | reads `reports/`, never writes there |
| `scripts/make_comparison_figures.py` | A, F, sidecars | calls existing inference and baseline functions; no new method |
| `scripts/make_readme_figures.py` (rewritten) | G1, G2 | reads `docs/results/`, so it runs in a fresh clone |
| `scripts/capture_dashboard.mjs` | H | local Chrome through Node's built-in WebSocket; no new dependency |

Old figures are retired only after their replacements are approved.

## 10. Case selection

**Rule**

1. **Population:** every triplet of the study's predefined test split, scored without truncation.
2. **Ordering:** ascending SatTSR per-sample MAE; ties broken by earliest timestamp.
3. **Cases:** nearest-rank percentiles, the k-th sample with k = ⌈q·n⌉, for q = 0.5 and 0.9.
4. **Seed:** the first in pre-registration order (1337, 2024, 7) whose checkpoint matches its recorded hash.
5. **Frozen:** the timestamps below are fixed now. No model output has been rendered or viewed for them.
6. **Both cases are shown**, with baseline errors and a provenance sidecar.

| Study | n | q | k | Target time (UTC) | Category | MAE SatTSR / linear / Farneback (K) |
|---|---|---|---|---|---|---|
| H1′, s1337 | 356 | 0.5 | 178 | 2025-05-28 21:50:28 | stratiform | 0.884 / 2.491 / 0.978 |
| H1′, s1337 | 356 | 0.9 | 321 | 2026-05-07 08:20:55 | stratiform | 1.446 / 3.111 / 1.587 |
| 1-min, s2024 | 3,273 | 0.5 | 1637 | 2026-06-22 21:41:57 | convective | 0.132 / 0.163 / 0.317 |
| 1-min, s2024 | 3,273 | 0.9 | 2946 | 2025-10-17 16:58:55 | stratiform | 0.251 / 0.375 / 0.807 |
| Uncertainty, `var_s1337` | 468 | 0.5 | 234 | 2026-01-15 03:00:21 | convective | 0.806 / — / — |
| Uncertainty, `var_s1337` | 468 | 0.9 | 422 | 2026-06-15 23:40:22 | convective | 0.948 / — / — |
| INSAT, s1337 (held) | 378 | 0.5 | 189 | 2024-10-13 13:15:00 | convective | 2.869 / not in report / 2.921 |
| INSAT, s1337 (held) | 378 | 0.9 | 341 | 2025-09-01 07:15:00 | convective | 4.004 / not in report / 4.295 |

Two cases differ from revision 1 (H1′ median and INSAT 90th), which used an undefined rounding.

The uncertainty cases come from the 468-triplet image report of `var_s1337`; the calibration numbers in 5.5 come from a 160-triplet sample. The caption says both.

**Figure check:** the script recomputes each panel's MAE and compares it with the report's value for that sample. A difference above 0.001 K stops the figure and is reported.

**Sidecar:** source files and SHA-256, checkpoint SHA-256, timestamps, selection rule, k and n, colour ranges, per-method MAE, script and git commit.

## 11. Result summaries and public verifiability

One JSON per study in `docs/results/`, rendered as tables in `docs/results/README.md`.

| Field | Content |
|---|---|
| `experiment_id`, `hypothesis`, `seed`, `status` | using the statuses of section 4 |
| `verdict` | as recorded, with the registered rule and its source file |
| `sensor`, `cadence_minutes`, `split`, `n_scored`, `truncated`, `test_blocks` | scope |
| `summary` | the report's aggregate block, copied unchanged |
| `checkpoint` | relative path, recorded SHA-256, `verification`: match / mismatch (overwritten) / not recorded |
| `source` | report path and SHA-256, git commit, manifest and hash where recorded |

The exporter refuses to write if any value looks like an absolute local path. The relation between `reports/calibration/` and `reports/calibration_rerun/` is confirmed before either is exported.

**What a reader can verify**

| Level | Check | Possible? |
|---|---|---|
| 1 | README numbers match `docs/results/` | Yes, by anyone |
| 2 | `docs/results/` matches the original reports | Only by someone holding the reports; their hashes are published |
| 3 | Baseline errors, recomputed from public NOAA GOES-19 data | In principle. It will be tested on one case before being claimed |
| 4 | Model errors | **No.** Weights are not released |

Publishing summaries makes claims traceable. It does not make them independently reproducible, and the README will say so.

**Proposed addition, needs your approval:** per-sample metric tables (timestamp, category, method, MAE, RMSE, PSNR) for H1-1min, H1′ and H1-INSAT. They let a reader recompute the means, the case selection and the bootstrap. This goes beyond "aggregate" summaries.

## 12. MOSDAC restrictions

**Product used:** `3RIMG_L1C_ASIA_MER` (INSAT-3DR Imager, L1C, Asia sector, Mercator).
**DOI:** `10.19038/SAC/10/3RIMG_L1C_ASIA_MER` ([MOSDAC catalogue](https://mosdac.gov.in/catalog/satellite?mission=INSAT-3DR)).

[MOSDAC Data Dissemination Guidelines](https://www.mosdac.gov.in/look/DOCS/mosdac-data-guidelines_english.pdf) (MRG/EPSA/SAC/Dec2020/Version1.0), section 4:

- the data's DOI must be used for citation, with the credit line "Data Source MOSDAC/SAC/ISRO. https://mosdac.gov.in";
- users may not resell or redistribute products downloaded or acquired from MOSDAC; value-added products they generate may be distributed; separate agreements may differ.

The [website copyright policy](https://www.mosdac.gov.in/copyright-policy) allows reproduction of website material with acknowledgement. It is not treated here as permission for data products. The guidelines do not define "value-added product".

| Item | Handling |
|---|---|
| INSAT input and truth frames | Not published |
| INSAT reconstructions, error maps, screenshots, Fani | **Held** until permission is confirmed |
| INSAT metrics, timestamps | Published as text, with DOI and credit line |
| Attribution | DOI and credit line added to the README and `docs/results/` |
| Existing INSAT-derived files in the repository | Part of the same permissions check; nothing is changed by this plan |

**To release the hold:** the owner checks the accepted MOSDAC data-access agreement for further restrictions and, if the value-added question is unclear, asks MOSDAC. The answer is recorded in `docs/reproducibility.md`.

## 13. Documentation plan

| File | Content |
|---|---|
| `docs/README.md` | index by type: protocol, results, paper, presentation, design notes |
| `docs/experiments.md` | every study: config, manifest, checkpoint, report, result document, status |
| `docs/configuration.md` | primary, exploratory and demo configs; the `flow_source` default |
| `docs/reproducibility.md` | verification levels, checkpoint hashes, data terms |
| `docs/glossary.md` | moved glossary |
| `scripts/README.md` | what each script does, what it writes, which run immediately without arguments |

## 14. Implementation order

| Step | Work | Gate |
|---|---|---|
| 1 | Result exporter and `docs/results/` | values match reports exactly |
| 2 | Comparison figures and sidecars (GOES only) | MAE check passes; you view every panel |
| 3 | Charts and SVG diagrams | checked at 880 px and 390 px widths |
| 4 | Dashboard screenshots | features verified on screen |
| 5 | Documentation index files | link check |
| 6 | README rewrite | every number traced; quickstart run in a fresh clone |
| 7 | `docs/README_REDESIGN_REPORT.md` | link and image check, lint, tests, CI; no change under `src/`, `configs/`, `experiments/`, `web/`, `reports/` |

Two pull requests: steps 1–4, then 5–7.

## 15. Open questions

1. Are per-sample metric tables approved (section 11)?
2. Is nearest-rank acceptable, with the two changed cases (section 10)?
3. Author names, order and citation year.
4. MOSDAC: what does your data-access agreement say? This blocks only the INSAT imagery.
