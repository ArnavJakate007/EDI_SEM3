# README redesign: Phase 2 plan

- **Date:** 2026-12-24 (revision 4)
- **Based on:** [README_REDESIGN_AUDIT.md](README_REDESIGN_AUDIT.md), commit `481f2e7`, plus the factual fixes in PR #14
- **Status:** approved in principle. No asset has been generated and no README content has been restructured.
- **Next, once PRs #14 and #17–#20 and this plan are merged:** GOES-19 result summaries first, then the rest of section 15.

## 0. What changed in revision 4

| Change | Section |
|---|---|
| Removal of unrelated slides and student identifiers recorded, with history cleanup left as a separate decision | 1, 16 |
| Implementation now waits for the cleanup PRs as well as PR #14 | 15, 16 |
| Final verification checklist added | 17 |

Revision 3:

| Change | Section |
|---|---|
| Per-sample metric tables approved, with test-block IDs, valid pixel counts, metric validity, checkpoint hashes and experiment identifiers | 12 |
| Aggregation, masking and bootstrap rules written down and checked against the recorded values | 11 |
| Nearest-rank at q = 0.5 clarified for even n | 10 |
| All INSAT imagery held, including what is already in the repository; no INSAT figures or screenshots, and no INSAT panel in any chart | 9, 13, audit section 11 |
| H1-1min intervals found in a recorded report and added | 5.1, 9 |

Revision 2 added the title clarification, the INSAT hold, the nearest-rank definition, the GOES dashboard run, and the exact values, diagram specifications, status map and verification levels.

## 1. Decisions in force

| Topic | Decision |
|---|---|
| Result summaries | Compact, traceable aggregates under `docs/results/` |
| Per-sample metric tables | Approved, with the schema in section 12 |
| Title | Keep "Cross-Sensor…", with the sensor-adapted clarification |
| Figure cases | Median and 90th percentile of SatTSR per-sample MAE (nearest-rank), fixed in advance |
| Fani / `insat_v4` | Not evidence for the pre-registered INSAT experiments; exploratory only |
| INSAT imagery | All held until redistribution permission is confirmed. Existing files are neither deleted nor removed from history without approval |
| `/dashboard` 404 | Separate application bug-fix task. Until it is fixed, no page presents a direct `/dashboard` address as working |
| Student identifiers | Removed from current files in PRs #17–#20. Git history, tags and pull-request refs are a separate decision |
| Student names | Academic credit is kept, subject to each person's agreement |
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
10. If a generated value differs from a recorded report or result document, work stops and the difference is reported. No value is adjusted to match.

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

Acknowledgements: built-versus-reused table (RIFE/IFNet, OpenCV); NOAA, JMA and MOSDAC/ISRO data, with the MOSDAC DOI and credit line from section 13, naming INSAT-3DR only. No project DOI and no license statement.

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

Source: `docs/h1-1min-result.md`; `reports/h1_1min/`. The intervals are in `reports/h1_1min/h1_verdict.md` and are not yet in any tracked file.

| Seed | MAE model / linear / Farneback (K) | MAE margin vs Farneback (K) | PSNR margin vs linear (dB) | PSNR margin vs Farneback (dB) | Checkpoint |
|---|---|---|---|---|---|
| 1337 | 0.1411 / 0.1900 / 0.3313 | +0.190 [+0.116, +0.286] | +2.535 | +7.447 | **overwritten** |
| 2024 | 0.1389 / 0.1900 / 0.3313 | +0.192 [+0.118, +0.288] | +2.670 | +7.582 | match |
| 7 | 0.1411 / 0.1900 / 0.3313 | +0.190 [+0.116, +0.287] | +2.576 | +7.488 | match |

RMSE: model 0.2358 / 0.2320 / 0.2342; linear 0.3297; Farneback 0.5551.

**A note on the generated file.** The last line of `h1_verdict.md` reads "H1: 0 of 0 seeds pass — UNRESOLVED". `scripts/paired_seeds.py` counts only seeds that have both a classical and a RAFT arm, and this study registered no RAFT arm. Its per-seed intervals exclude zero on MAE and RMSE for all three seeds, which is what the recorded verdict ("confirmed") rests on. Neither file is edited; the exporter takes the verdict from `docs/h1-1min-result.md` and records this note.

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

Source: `docs/insat-multiseed-result.md`, `docs/insat-raft-multiseed-result.md`. Text and tables only.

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
| 9 | Evaluation and decision | section 11 |

B (`temporal-gap.svg`, 880×260) is a timeline with observed scans and unobserved intervals at 10 and 30 minutes, labelled "schematic", with no satellite-like imagery.

## 9. Figure specifications

All imagery and screenshots are GOES-19.

| ID | File (`docs/figures/`) | Content | Data | Alt text (draft) |
|---|---|---|---|---|
| A | `hero.png` | input, **synthetic** middle, input, with times | H1′ median case | "Two observed GOES-19 infrared frames with a synthesised frame between them, labelled synthetic" |
| F1 | `comparison-goes-10min.png` | both H1′ cases | `clean_classical_s1337` | "Ground truth and three reconstructions of held-out frames with absolute error maps" |
| F2 | `comparison-goes-1min.png` | both 1-minute cases | `paper_classical_1min_s2024` | as F1, 1-minute |
| F3 | INSAT comparison | **held; not generated** | — | — |
| F4 | `uncertainty.png` | truth, synthesis, predicted σ, absolute error; both cases | `var_s1337` | "Predicted uncertainty beside actual error for held-out frames" |
| G1 | `margins.png` | per-seed MAE margins over Farneback with intervals and a zero line; panels for H1, H1′ and H1-1min | sections 5.1–5.3 | "Per-seed error margins; the original H1 crosses zero and was rejected" |
| G2 | `mae.png` | MAE of linear, Farneback and SatTSR; panels for 1-minute and H1′; y from zero | sections 5.1–5.2 | "Mean absolute error in kelvin for model and baselines" |
| H | `dashboard-*.png` | dashboard views of a GOES-19 hold-out run | run made with the existing `sattsr infer --holdout` | "SatTSR dashboard showing observed and synthesised GOES-19 frames" |

G1 has no INSAT panel. INSAT numbers appear only in text tables.

**Layout of F1–F2, per case.** Row 1: input t−Δ, input t+Δ, truth, linear, Farneback, SatTSR. Row 2: absolute error under each of the three methods, then the difference |error Farneback| − |error SatTSR|. MAE of all three methods is printed with each case. Brightness temperature uses inverted grey with a K colour bar; the three error maps share one range; the difference map is centred on zero; missing pixels get a distinct colour. **No range is chosen to exaggerate differences.** GOES mesoscale frames here are 210×210 px and are shown without interpolation.

H does not screenshot the landing page, which contains INSAT imagery. The capture script navigates to the dashboard, selects the GOES run, then captures. Each screenshot is checked for INSAT thumbnails before it is kept. The Motion and Confidence tabs are shown only if that run has the data.

**Generators**

| Script | Makes | Notes |
|---|---|---|
| `scripts/export_result_summaries.py` | `docs/results/` | reads `reports/` and the frame cache; never writes to either |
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

**Nearest-rank is not the conventional median when n is even.** For q = 0.5 and n = 356, k = ⌈178⌉ = **178**: the 178th value in ascending order, not the average of the 178th and 179th. For H1′ s1337 those are 0.8836 K (2025-05-28 21:50:28, selected) and 0.8894 K (2026-09-06 22:30:55); their average, 0.8865 K, belongs to no frame. The same applies to n = 468 and 378. Captions say "nearest-rank median".

| Study | n | q | k | Target time (UTC) | Category | MAE SatTSR / linear / Farneback (K) |
|---|---|---|---|---|---|---|
| H1′, s1337 | 356 | 0.5 | 178 | 2025-05-28 21:50:28 | stratiform | 0.884 / 2.491 / 0.978 |
| H1′, s1337 | 356 | 0.9 | 321 | 2026-05-07 08:20:55 | stratiform | 1.446 / 3.111 / 1.587 |
| 1-min, s2024 | 3,273 | 0.5 | 1637 | 2026-06-22 21:41:57 | convective | 0.132 / 0.163 / 0.317 |
| 1-min, s2024 | 3,273 | 0.9 | 2946 | 2025-10-17 16:58:55 | stratiform | 0.251 / 0.375 / 0.807 |
| Uncertainty, `var_s1337` | 468 | 0.5 | 234 | 2026-01-15 03:00:21 | convective | 0.806 / — / — |
| Uncertainty, `var_s1337` | 468 | 0.9 | 422 | 2026-06-15 23:40:22 | convective | 0.948 / — / — |

The INSAT cases fixed in revision 2 (k = 189 and 341 of 378, s1337) stay on record in git history and are not rendered.

The uncertainty cases come from the 468-triplet image report of `var_s1337`; the calibration numbers in 5.5 come from a 160-triplet sample. The caption says both.

**Figure check:** the script recomputes each panel's MAE and compares it with the report's value for that sample. A difference above 0.001 K stops the figure and is reported.

**Sidecar:** source files and SHA-256, checkpoint SHA-256, timestamps, selection rule, k and n, colour ranges, per-method MAE, script and git commit.

## 11. How the published summaries were calculated

These rules are read from the code and will be copied into `docs/results/README.md`. They describe what was done; nothing is changed.

### 11.1 One triplet, one method

- The target is the real middle frame. Model and baselines use the triplet's own time fraction t = (t₁ − t₀)/(t₂ − t₀), which is not exactly 0.5 (0.487 to 0.525 on the 1-minute data).
- **Scoring mask:** pixels where both the prediction and the target are finite. The mask is computed per method.
- **MAE:** mean |prediction − target| over the mask, in kelvin. **RMSE:** √MSE over the mask.
- **PSNR:** 20·log₁₀(150 K) − 10·log₁₀(MSE), capped at 100 dB when MSE ≤ 1e-12.
- **SSIM:** Gaussian window, σ = 1.5, data range 150 K. Unscored pixels are filled with the mean of the target's scored pixels; a 5-pixel border is excluded; the mean is over scored interior pixels.
- A metric with no scored pixel is not-a-number and is stored as empty.

Code: `src/sattsr/eval/metrics.py`.

### 11.2 Missing data

| Method | Input handling | Output is missing where |
|---|---|---|
| SatTSR (current code) | each input's missing pixels filled with that input's mean | **both** inputs are missing |
| Farneback, TV-L1 | the same fill | **both** inputs are missing |
| Linear | none | **either** input is missing |

So the linear baseline can be scored on fewer pixels than the other methods.

| Test set | Triplets with any missing pixel | Of which linear is scored on fewer pixels |
|---|---|---|
| H1′ | 0 of 356 | 0 |
| 1-minute | 236 of 3,273 (as little as 60% of pixels scored) | 0: all methods share the mask |
| 10-minute, s1337 / s2024 / s7 | 0 / 3 / 2 of 160 | 0 / 3 / 2 |
| Uncertainty, s1337 / s2024 / s7 | 0 / 8 / 6 of 468 / 374 / 450 | 0 / 8 / 6 (no linear score is reported here) |

**Exception, on record:** the original 10-minute run (H1 as run) filled the model's missing pixels with 180 K, not the field mean. That protocol deviation is why the secondary, protocol-corrected column exists (`docs/test-result.md`).

### 11.3 A run's summary

- `summary.overall` is the **unweighted mean of the finite per-sample values**, per method and per metric. A triplet with few scored pixels weighs the same as a complete one. There is no weighting by week or day.
- A summary RMSE is therefore the mean of per-triplet RMSE, not the root of a pooled MSE. A summary PSNR is the mean of per-triplet PSNR.
- A margin quoted as a difference of two summaries (for example "+2.535 dB over linear") is one mean minus the other. "+2.59 dB" is the average of that difference over three seeds.

Code: `src/sattsr/eval/report.py` (`aggregate`).

### 11.4 Paired margins and intervals

1. Pair two methods by target timestamp. A triplet missing either value is left out.
2. Sign each difference so that positive means the first method is better.
3. Group by **block**: ISO year and week for GOES, calendar day for INSAT.
4. The point estimate is the mean over all paired triplets, which equals the size-weighted mean of the block means.
5. Draw as many blocks as there are, with replacement, 10,000 times (`numpy.random.default_rng(1337)`, the same seed for every run). Each draw's value is the size-weighted mean of the drawn block means.
6. The 95% interval is the 2.5th to 97.5th percentile of those values.

"Weeks won" counts blocks whose mean margin is positive. A cross-seed figure is the unweighted mean of the per-seed values. With 8 to 11 blocks the intervals are indicative, as the result documents state; below 8 the code flags them.

Code: `src/sattsr/eval/benchmark.py` (`pair_samples`, `block_bootstrap`).

| Study | Analysis | Block (count) | Record |
|---|---|---|---|
| H1, H2 (both runs) | `scripts/paired_seeds.py` | week (8) | `docs/test-result-tables.md`, `…-secondary-tables.md` |
| H1′, H2′ | `scripts/paired_seeds.py` | week (10) | `docs/h1prime-result-tables.md` |
| H1-1min | `scripts/paired_seeds.py` | week (11) | `reports/h1_1min/h1_verdict.md` |
| H1-INSAT, H2-INSAT | `experiments/archive/scripts/insat_multiseed_analysis.py` | day (10) | `docs/insat-multiseed-result.md` |
| INSAT RAFT ablation | `experiments/archive/scripts/insat_raft_multiseed_analysis.py` | day (10) | `docs/insat-raft-multiseed-result.md` |
| Himawari-8 | differences of summary means, no interval | — | `docs/himawari-sweep-result.md` |

### 11.5 Quantities calculated differently

- **H4′:** for each seed, the mean over triplets of MAE(32-channel) − MAE(full); then the mean of the three seeds. The margin is 25% of the full model's mean advantage over Farneback.
- **Calibration:** pooled over pixels, taking every 4th pixel in each direction. Pixels are sorted into 10 equal-count bins by predicted σ; calibration error is the count-weighted mean of |mean σ − RMS error|; z-spread is the standard deviation of error/σ. The convective stratum is pixels whose true temperature is below 235 K. **It cannot be recomputed from per-sample tables** (`scripts/calibration_eval.py`).

### 11.6 Check performed on 2026-12-23

| Check | Result |
|---|---|
| Every `summary.overall` mean in the H1′, 1-minute, 10-minute (both runs), INSAT and Himawari reports used above, recomputed from per-sample values | no difference |
| Every interval, and every model-versus-Farneback week count, in the records listed in 11.4, recomputed by an independent implementation of these rules that does not import `sattsr.eval` | no difference |
| Linear-baseline MAE recomputed from cached frames for H1′ s1337 (356), 1-minute s2024 (3,273) and 10-minute s1337/s2024/s7 (480) triplets | no difference |
| H4′ mean difference and margin; H1′ linear and Farneback MAE | match |

Calibration values were not recomputed: that needs a model run. No model was run for any check.

## 12. Result summaries and public verifiability

**This pass is GOES-19 only** (H1, H2, H1′, H2′, H4′, H1-1min, H2-1min, TV-L1, calibration). INSAT and Himawari keep their existing result documents until a further go-ahead.

### 12.1 Run summaries

One JSON per run in `docs/results/`, rendered as tables in `docs/results/README.md`.

| Field | Content |
|---|---|
| `experiment_id` | `<report folder>/<report name>`, for example `h1prime/test_clean_classical_s1337` |
| `hypothesis`, `seed`, `status` | statuses of section 4 |
| `verdict` | as recorded, with the registered rule and its source file |
| `sensor`, `cadence_minutes`, `split`, `n_scored`, `truncated`, `test_blocks` | scope; `test_blocks` is derived |
| `summary` | the report's aggregate block, copied unchanged |
| `checkpoint` | relative path, recorded SHA-256, `verification`: match / mismatch (overwritten) / not recorded |
| `source` | report path and SHA-256, git commit, manifest and hash where recorded |

### 12.2 Per-sample metric tables

`docs/results/samples/<experiment_id>.csv`, one row per triplet and method. **C** = copied from the report; **D** = derived by the exporter, because the report does not store it.

| Column | | Content |
|---|---|---|
| `experiment_id` | D | as above |
| `seed` | D | from the report name |
| `checkpoint_sha256` | C | recorded in the report. On baseline rows it identifies the run, not the baseline |
| `checkpoint_verification` | D | match / mismatch / not_recorded |
| `timestamp_utc` | C | target frame |
| `test_block` | D | ISO week, for example `2025-W22` |
| `t_fraction` | D | (t₁ − t₀)/(t₂ − t₀) |
| `category` | C | heuristic event label |
| `method` | C | model, linear or farneback |
| `mae_k`, `rmse_k`, `psnr_db`, `ssim` | C | empty when not finite |
| `metric_validity` | D | `ok`, `psnr_capped`, `no_valid_pixels` or `not_finite` |
| `n_pixels_total` | D | frame height × width |
| `n_pixels_valid` | D | pixels in this method's scoring mask, from the cached target and input frames and the rules in 11.2. The model is not run |

TV-L1's report holds only run-level means, so it has a summary and no per-sample table. FSIM and motion metrics are not exported, because no published summary uses them. The GOES-19 tables are expected to be about 45,000 rows, roughly 12 MB of text.

**Exporter gates.** It writes nothing and reports the difference if any of these fails:

1. the means of the exported rows equal `summary.overall`;
2. the linear MAE recomputed from cached frames equals the report's for every triplet (this also shows that the pixel counts come from the scored frames);
3. the recorded intervals are reproduced to the printed precision;
4. no value looks like an absolute local path.

The relation between `reports/calibration/` and `reports/calibration_rerun/` is confirmed before either is exported.

### 12.3 What a reader can verify

| Level | Check | Possible? |
|---|---|---|
| 1 | README numbers match `docs/results/` | Yes, by anyone |
| 2 | Summaries and intervals follow from the per-sample tables | Yes, by anyone |
| 3 | `docs/results/` matches the original reports | Only by someone holding the reports; their hashes are published |
| 4 | Baseline errors, recomputed from public NOAA GOES-19 data | In principle. It will be tested on one case from a fresh download before being claimed |
| 5 | Model errors | **No.** Weights are not released |

Publishing summaries makes claims traceable. It does not make them independently reproducible, and the README will say so.

## 13. MOSDAC restrictions

**Product used:** `3RIMG_L1C_ASIA_MER` (INSAT-3DR Imager, L1C, Asia sector, Mercator).
**DOI:** `10.19038/SAC/10/3RIMG_L1C_ASIA_MER` ([MOSDAC catalogue](https://mosdac.gov.in/catalog/satellite?mission=INSAT-3DR)).

[MOSDAC Data Dissemination Guidelines](https://www.mosdac.gov.in/look/DOCS/mosdac-data-guidelines_english.pdf) (MRG/EPSA/SAC/Dec2020/Version1.0), section 4:

- the data's DOI must be used for citation, with the credit line "Data Source MOSDAC/SAC/ISRO. https://mosdac.gov.in";
- users may not resell or redistribute products downloaded or acquired from MOSDAC; value-added products they generate may be distributed; separate agreements may differ.

The [website copyright policy](https://www.mosdac.gov.in/copyright-policy) allows reproduction of website material with acknowledgement. It is not treated here as permission for data products. The guidelines do not define "value-added product".

| Item | Handling |
|---|---|
| New INSAT figures or screenshots | **Not generated** until permission is confirmed |
| INSAT imagery already in the repository | **On hold:** not reused, linked from the README or copied. Inventory in audit section 11. Nothing deleted and no history rewritten without approval |
| INSAT metrics, timestamps | Published as text, with DOI and credit line |
| Attribution | DOI and credit line added to the README and `docs/results/` |

**To release the hold:** the owner checks the accepted MOSDAC data-access agreement for further restrictions and, if the value-added question is unclear, asks MOSDAC. The answer is recorded in `docs/reproducibility.md`.

## 14. Documentation plan

| File | Content |
|---|---|
| `docs/README.md` | index by type: protocol, results, paper, presentation, design notes |
| `docs/experiments.md` | every study: config, manifest, checkpoint, report, result document, status |
| `docs/configuration.md` | primary, exploratory and demo configs; the `flow_source` default |
| `docs/reproducibility.md` | verification levels, checkpoint hashes, data terms |
| `docs/glossary.md` | moved glossary |
| `scripts/README.md` | what each script does, what it writes, which run immediately without arguments |

## 15. Implementation order

| Step | Work | Gate |
|---|---|---|
| 1 | Result exporter, `docs/results/`, per-sample tables (GOES-19) | the gates in 12.2 |
| 2 | Comparison and uncertainty figures with sidecars, hero (GOES-19) | MAE check passes; you view every panel |
| 3 | Result charts G1 and G2 (GOES-19) | values match `docs/results/`; checked at 880 px and 390 px widths |
| 4 | SVG diagrams | checked at both widths |
| 5 | Dashboard screenshots | features verified on screen |
| 6 | Documentation index files | link check |
| 7 | README rewrite | every number traced; quickstart run in a fresh clone |
| 8 | `docs/README_REDESIGN_REPORT.md` | link and image check, lint, tests, CI; no change under `src/`, `configs/`, `experiments/`, `web/`, `reports/` |

Model code, evaluation methodology, training, inference, datasets and configurations are not changed at any step. The new files under `scripts/` call existing functions.

## 16. Gate and open items

**Gate:** implementation starts once PR #14, the cleanup PRs (#17, #18, #19, #20) and this plan are merged. Steps 1–7 then run in order, followed by the checks in section 17. Merging to `main`, tagging and releasing are the repository owner's actions.

Open:

1. Author names, order and citation year, and each named person's agreement. At present the README credits one author and the paper and reports credit four students.
2. MOSDAC: what does your data-access agreement say? This decides whether the INSAT imagery stays held.
3. The INSAT imagery already in the repository (audit section 11): keep while the permission is checked, or remove it from the current tree now?
4. Whether the institute's report format requires the columns that PR #19 removes.
5. Whether to clean up history. Rewriting it does not clear pull-request diffs, which needs a request to GitHub Support.
6. A license, before the repository is presented as open source.
7. The semester is given as I in the project report and 3 in the EDI report.

## 17. Final verification checklist

Run before the last pull request is offered for merge. Each item is recorded as passed, failed or not checked.

1. The README renders correctly on GitHub.
2. Every image, diagram and internal link loads.
3. No citation points to an ignored or unavailable file. `reports/` is not tracked, and the README currently cites it; each such citation moves to `docs/results/` or is marked as not public.
4. Architecture and results match the implementation.
5. No unsupported cross-sensor generalisation claim.
6. Final, exploratory and rejected experiments are labelled as such.
7. The limits from unreleased weights and reports are stated.
8. No student identifier remains in any current public file.
9. No INSAT-derived image is newly published.
10. The committed frontend build matches its source. If frontend assets changed, it is regenerated and committed.
11. Tests, lint, type check and production build pass.
12. A fresh clone can follow the documented installation and verification steps.
