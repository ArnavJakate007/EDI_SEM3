# README redesign: Phase 1 audit

- **Date:** 2026-12-23
- **Audited commit:** `481f2e7` (`origin/main`)
- **Status:** approved by the owner. This file was the only change made in Phase 1.
- **Since the audit:** items 1–3 of section 0 and items 7–8 of section 6 are addressed in PR #14; item 13 of section 6 is tracked in issue #15.
- **Extended 2026-12-23:** section 11 adds an inventory of INSAT imagery across the current files, documents, built front-end assets and public history. All of it is on hold, which supersedes the INSAT entries in sections 4.3, 5 and 9.

**How to read the labels**

| Label | Meaning |
|---|---|
| **Code** | Read in the source under `src/`, `web/`, `scripts/` or `configs/` |
| **Report** | Read from a JSON file under `reports/` or a summary under `experiments/` |
| **Doc** | Stated in a file under `docs/`; not independently recomputed |
| **Unverified** | No source found, or not checked |

No model was retrained and no evaluation was re-run. "Hash match" means the checkpoint on disk has the SHA-256 that the report recorded; it does not mean the numbers were reproduced.

## 0. Fix first

These are wrong or broken on `main` today, whatever happens to the redesign.

| # | Problem | Where | Evidence |
|---|---|---|---|
| 1 | **H1 is described as a test on 1-minute gaps. It was scored on the 10-minute test split.** The stated cause, "distribution shift", is also wrong. | `README.md` lines 11, 13, 56, 178, 244; `docs/figures/claims_table.svg` | `reports/test_clean_classical_s*.json` (160 triplets per seed, 10-minute spacing); `docs/test-result.md` gives the cause as a missing-data fill deviation (180 K fill on the model path only) |
| 2 | **INSAT is listed under 10-minute cadence. INSAT-3DR data here is 30-minute.** This sentence was added in the last README edit. | `README.md` lines 11, 178 | `configs/insat.yaml`, `configs/insat_v4.yaml` (`cadence_minutes: 30`) |
| 3 | Broken sentence: "Given two real brightness-temperature frames 2 minutes apart; the model synthesises…" (also from the last edit) | `README.md` line 11 | — |
| 4 | `reports/` is gitignored, so every `reports/…` citation points at a file that is not in the public repository. | `.gitignore` line 11; `README.md` Figures 1–2, per-seed tables, "Evaluation integrity" | 0 tracked files under `reports/`. A fresh clone cannot run `scripts/make_readme_figures.py` |
| 5 | The README cites `docs/h2-gap10-preregistration.md`, which is not on `main`. | `README.md` line 109 | The file is only in open PR #10. The tag `prereg-h2-gap10` exists on the remote |
| 6 | Opening `/dashboard` directly (or reloading it) returns **HTTP 404**, although the landing page links to it. | `web/app.py` | Fresh server from `main`. In-app navigation is handled by React Router. This is an application bug, outside this scope |

The origin of problem 1 is the "Why this test exists" section of `docs/h1-1min-preregistration.md`, repeated in `docs/h1-1min-result.md`. A pre-registration should not be rewritten; a dated correction note is the appropriate fix.

## 1. Repository structure assessment

| Path | Tracked files | Contents | Documentation state |
|---|---:|---|---|
| `src/sattsr/` | 64 | data, io, geo, models, losses, train, eval, infer, viz, monitor, config, CLI | Clear module boundaries; no architecture page for the package |
| `web/` | 197 | FastAPI app (`app.py`), React front end, committed build in `web/static` | Build and sync rule described in `CONTRIBUTING.md` and CI |
| `docs/` | 102 | pre-registrations, results, paper, presentation, reports | **No index.** Research records, design plans and deliverables are mixed in one folder |
| `experiments/` | 97 | configs, frozen manifests, summary JSONs, archived scripts | Good provenance; several docs still cite archived scripts by their old `scripts/` paths |
| `tests/` | 89 | data, eval, infer, io, losses, models, train, viz, web | Not run in this audit; CI passed on `481f2e7` |
| `configs/` | 29 | training and demo YAML | No reference page saying which configs are primary |
| `scripts/` | 13 | download, evaluation, figures | No `scripts/README.md`; two scripts have no argument parsing and run immediately |
| `research_notes/` | 5 | literature notes | Not linked from the README |

Not in the repository: checkpoints, data caches, `runs/`, `reports/`. There is **no `LICENSE` file**, and release `v0.1.0` has no assets.

## 2. Actual model architecture

Source: `src/sattsr/models/` (**Code**). Parameter counts were measured from checkpoints on disk.

```
I0, I2 (1×H×W, brightness temperature scaled 180–330 K → 0–1)
 │
 ├─ 1. Flow initialisation          classical: Farneback both ways, outside the network
 │                                  raft:      RAFT-lite (learned)          none: zeros
 │     scaled to time t by linear motion:  F_t→0 = −t·F_0→2,  F_t→2 = −(1−t)·F_2→0
 │
 ├─ 2. IFNet, coarse to fine        three IFBlocks, scales 4 → 2 → 1
 │     in (8 ch): warped0, warped2, t map, mask logit, flow (4)
 │     out: flow and mask corrections (added at each stage)
 │     merged = σ·warped0 + (1−σ)·warped2
 │
 ├─ 3. RefineNet (small U-Net)      2 levels, 32 channels
 │     in (7 ch): I0, I2, warped0, warped2, merged, σ, |warped0 − warped2|
 │     out: residual in ±0.5 (tanh);  prediction = clip(merged + residual, 0, 1)
 │
 └─ 4. VarianceHead (optional)      same 7 ch → log-variance, clamped to [−14, 1]
```

| Variant | IFNet | Refiner | Flow net | Variance | Total | Used for |
|---|---:|---:|---:|---:|---:|---|
| Classical flow | 965,967 | 160,577 | 0 | — | **1,126,544** | H1, H1′, H1-1min, Himawari, INSAT |
| RAFT-lite | 965,967 | 160,577 | 430,730 | — | 1,557,274 | H2 comparison arm (rejected) |
| Classical + variance | 965,967 | 160,577 | 0 | 8,193 | 1,134,737 | calibration study |

**Documentation traps to avoid**

- `ModelConfig.flow_source` **defaults to `"raft"`**, but every headline result uses `"classical"`.
- `docs/architecture/model-architecture.html` is detailed and useful, but it draws the RAFT-lite default (1,557,274), the arm that lost.
- Uncertainty maps exist only with a variance-head checkpoint. The 1-minute and H1′ checkpoints have none.
- Some older checkpoints (`paper_classical_s*`, `pretrain`, `variance`) have a 6-channel refiner input (1,126,256). Do not use them to describe the current model.

**Training objective** (`losses/composite.py`): Charbonnier 1.0 (replaced by Gaussian NLL when the variance head is on) + 0.25 (1 − SSIM) + 0.05 edge-aware flow smoothness + 0.10 warp consistency + 0.05 radiometric mean consistency.

## 3. Actual inference workflow

Source: `infer/pipeline.py`, `infer/recursive.py`, `infer/validation.py`, `io/writer.py` (**Code**).

1. Read frames from a sensor reader or the `.npy` cache.
2. Fill missing pixels with the field mean, then pad to the required multiple (16).
3. Cut into 256-pixel tiles with 32-pixel overlap.
4. Normalise; compute Farneback flow per tile (classical variant).
5. Run the model, reassemble with a Hann window, convert back to kelvin.
6. Set pixels that are invalid in **both** inputs to NaN.
7. Optionally densify by recursive midpoint bisection. The factor must be a power of two; synthetic frames become inputs for the next level.
8. Write CF-1.8 NetCDF with `brightness_temperature`, an int8 `synthetic` flag, optional `bt_variance` and a warning comment, plus `manifest.json`.
9. In hold-out mode, keep real frames at skipped times and write `validation.nc` / `validation.json` with a Farneback comparison.

**Evaluation** (`eval/`): baselines are linear blend, Farneback and TV-L1; image metrics are MAE, RMSE, PSNR (range 150 K), SSIM and FSIM; motion metrics are displacement error and CSI/POD/FAR at 235 K. Splits are blocked by whole days or weeks.

**Interfaces:** the `sattsr` CLI (`prepare`, `train`, `finetune`, `evaluate`, `infer`, `render`, `serve`, `prune`, `fetch-goes`) and a FastAPI app that serves the React front end (`/` landing, `/dashboard`).

## 4. Experimental results inventory

### 4.1 Headline results

| Study | Data and split | n | Result | Status | Source |
|---|---|---:|---|---|---|
| **H1-1min / H2-1min** | GOES-19, 1-min cadence, 11 test weeks | 3,273 | MAE model 0.1411 / 0.1389 / 0.1411 K (s1337, s2024, s7); linear 0.1900; Farneback 0.3313. ΔPSNR vs linear +2.54 / +2.67 / +2.58 dB | Final | `reports/h1_1min/` |
| **H1′** | GOES-19 mesoscale, 10-min cadence | 356 | MAE model 0.874 / 0.872 / 0.869 K; linear 1.575; Farneback 0.949. 3/3 pass | Final, confirmatory | `reports/h1prime/` |
| **H1** (original) | GOES-19, 10-min cadence | 160 per seed | MAE margin vs Farneback +0.081 / −0.060 / +0.007 K. **Rejected, 1/3** | Final, negative | `docs/test-result.md` |
| **H2** | same | 160 per seed | Classical beats RAFT-lite, mean +1.24 dB | Final | `docs/test-result.md` |
| **H1-INSAT / H2-INSAT** | INSAT-3DR, 30-min, fine-tuned | 378–403 | MAE margin vs Farneback +0.107 / +0.123 / +0.112 K (s7, s1337, s2024); fine-tune vs zero-shot mean +0.397 dB | Final, **absent from the README** | `docs/insat-multiseed-result.md` |
| **Himawari retrain** | Himawari-8, 10-min | 188 / 181 / 215 | ΔPSNR vs Farneback +0.634 / +0.515 / +0.536 dB | Exploratory, not pre-registered; no linear baseline | `docs/himawari-sweep-result.md` |
| **Calibration rerun** | GOES-19 test | 160 per seed | z-spread 0.891 / 0.957 / 0.989; calibration error 0.106 / 0.060 / 0.065 K. 2/3 | Final | `docs/calibration-rerun-result.md` |

### 4.2 Supporting and negative results (keep all)

| Item | Outcome | Source |
|---|---|---|
| TV-L1 baseline | Much worse: MAE 1.870 K vs Farneback 0.949 on 356 triplets | `docs/tvl1-baseline-result.md` |
| IFNet ablation, width arm | 408,560 parameters (−64%) non-inferior | `docs/ifnet-ablation-result.md` |
| INSAT RAFT ablation | Classical better by mean +0.155 dB | `docs/insat-raft-multiseed-result.md` |
| `insat_v4` | Single seed, 1,821 triplets: MAE model 1.946, linear 2.356, Farneback 1.948 K (model ≈ Farneback) | `reports/insat_v4_test.json` |
| G2 | Amended; P4 failed | `docs/g2-result.md` |
| G3 | Undecided, r = 0.487 | `docs/g3-result.md` |
| G4 | Incomplete | `docs/g4-result.md` |

### 4.3 Checkpoints and reproducibility

| Reports | Checkpoint state |
|---|---|
| H1′, calibration rerun, 1-min s2024 and s7 | Hash match |
| **1-min s1337** | **Mismatch** (checkpoint overwritten 2026-12-21; recorded values stand, cannot be re-verified) |
| `reports/insat/real_test.json` (older) | Mismatch; later `insat_v2` reports match |
| Several exploratory reports (`ablate_*`, `eval_exp_*`, `eval_himawari`, zero-shot pilot, `calibration/cal_*`) | No hash recorded; treat as experimental |

The README lists Himawari hashes as "—" although they match the files on disk.

**What visual comparisons can honestly be generated:** the owner's machine has the frame caches, checkpoints and a CUDA GPU, so real input / truth / linear / Farneback / SatTSR / error panels can be rendered for GOES 1-min (s2024 or s7), GOES mesoscale 10-min and INSAT. Outsiders cannot regenerate them, because neither data nor weights are published.

## 5. Existing visual asset assessment

| Asset | Used in README | Accurate | Readable | Verdict |
|---|---|---|---|---|
| `docs/figures/mae_bar.png` | yes | yes | yes, but error bars are invisible and the title is long | **Improve** |
| `docs/figures/mae_per_seed.png` | yes | values yes | **No:** 12 duplicate legend entries and fully overlapping points | **Replace** (cause: `scripts/make_readme_figures.py`, about lines 150–192) |
| `docs/figures/pipeline.svg` | yes | **incomplete:** no Farneback initialisation, no refiner | yes | **Replace** |
| README Mermaid diagram | yes | same omissions | yes | **Remove** (duplicate) |
| `docs/figures/architecture.svg` | no | partly: variance head not marked optional | small | **Replace** |
| `docs/figures/claims_table.svg` | no | **No:** wrong H1 task and cause; "+1.05 dB (10-min sweep)" is H2′ mesoscale (10-min was +1.24); "+0.107–+0.123 K" is labelled fine-tune vs zero-shot but is the margin **vs Farneback** | yes | **Remove** (a Markdown table does this better) |
| `docs/architecture/model-architecture.html` | no | yes for the RAFT default only | interactive page; does not render on GitHub | **Retain**, add a note naming the variant |
| `docs/paper/figures/fig1_system.svg`, `fig2_model.svg` | no | broadly yes | print-oriented, small on GitHub | **Retain** in the paper; use as reference only (`docs/paper` is not to be edited) |
| `docs/paper/figures/fig6_fani_panel.png` | no | yes, real INSAT data; no linear baseline | yes | **Retain** in the paper; do not reuse elsewhere while the INSAT hold applies (section 11) |
| `docs/presentation/presentation_assets/dashboard_*.png` | no | genuine screenshots; may lag the current UI | yes | **Retake** from current build |
| `web/frontend/src/assets/landing/` photos | no | illustrative photography | yes | **Do not use** as results or as data |

## 6. Technical inconsistencies found

Beyond the six items in section 0:

| # | Inconsistency |
|---|---|
| 7 | `scripts/demo_synthetic.py` says it runs the IFNet interpolator with random weights to verify the forward pass. The code performs only a linear blend of random noise, so it verifies nothing about the model. |
| 8 | README diagrams present an uncertainty map as a standard output; it requires the optional variance head. |
| 9 | The README "Calibration" row states only the z-spread criterion; the rule also requires calibration error < 0.20 K. |
| 10 | The README has no INSAT result rows, although INSAT has pre-registered three-seed results. |
| 11 | The 1-minute test set contains no cyclonic scenes, 50 growing-cooling cases and 0 vigorous ones. This limit on the headline claim is not prominent. |
| 12 | `docs/h1-1min-result.md` cites `g3-result.md` for Himawari. |
| 13 | Landing page (application code, **out of scope**): "Calib. error 0.125 K" comes from the earlier single-model run, and its note says the clean-split rerun is pending although it has run; "Farnebäck led by 1.24 dB" describes the classical-flow **model** against the RAFT-lite model. "A replication on a different sensor" does not say it means WR-Net's published claim (corrected 2026-12-23: an earlier version of this row wrongly called it false). |
| 14 | Landing page "30 → 7.5 min" is supported by the recursive code path, but no ground truth exists at 7.5 minutes, so it is **not validated**. |
| 15 | The GitHub repository description says "(3 seeds)" without the s1337 caveat. |

## 7. Missing information and assets

| Missing | Why it matters | Can Claude produce it? |
|---|---|---|
| Problem illustration (temporal gap) | The motivation is text only | Yes, schematic SVG, labelled as schematic |
| Real reconstruction comparison | The main evidence a reader wants | Yes, from local data and existing checkpoints |
| Absolute-error maps with shared colour scale | Shows where the model fails | Yes, same source |
| Current dashboard screenshots | Section 9 of the target README | Yes, headless Chrome |
| Public copies of result summaries | Claims cannot be checked from a clone | Yes, if approved (question 2) |
| `docs/README.md` index | 100+ files with no entry point | Yes |
| Config and experiment index | Readers cannot tell primary from exploratory | Yes |
| `LICENSE` | Others cannot legally reuse the code | **Your decision** |
| Released weights or data sample | No one else can run real inference | **Your decision** |
| Citation metadata (authors as they should be cited) | Section 14 | **You must supply or confirm** |
| External source for the NEdT ≈ 0.1 K noise floor | README labels it inferred; the fact sheet is not in the repo | Unverified |

## 8. Proposed README structure

Your 14 sections, with what each would contain. Target: a short main page, with detail moved into `docs/` and nothing deleted.

| # | Section | Content | Visual |
|---|---|---|---|
| 1 | Hero | SatTSR, full title, one sentence, headline result with its caveat, links | A |
| 2 | The problem | Scan cadence and the unobserved gap | B |
| 3 | Proposed solution | Three sentences: flow initialisation, learned correction, synthetic flag | — |
| 4 | Research gap and motivation | Only what the repo's notes and paper support; no new citations | — |
| 5 | System architecture | Sensors → preparation → inference → NetCDF → evaluation and dashboard | C |
| 6 | Model architecture | Purpose, inputs, operation, outputs per component; classical variant first | D |
| 7 | Methodology | Nine stages with equations checked against code | E |
| 8 | Results and evaluation | 1-min, H1′, INSAT, Himawari (exploratory), negative results, split labels | F, G |
| 9 | Dashboard preview | Real screenshots; features visible in them only | H |
| 10 | Installation and quickstart | Tested commands; synthetic demo marked **linear interpolation, not the model** | — |
| 11 | Repository structure | Short tree | — |
| 12 | Documentation and research resources | Index of pre-registrations, results, paper | — |
| 13 | Limitations and future work | No released weights, s1337, no cyclonic 1-min scenes, 9-frame densification untested, H1 rejection | — |
| 14 | Citation and acknowledgements | Built-versus-reused table, data providers; no invented DOI | — |

Moved out of the README into `docs/`: the checkpoint hash table, per-seed tables beyond the headline, the glossary and the full evaluation-integrity text. Each stays linked.

## 9. Proposed visual asset inventory

All under `docs/figures/`, with generating scripts in `scripts/` (documentation only). SVG for diagrams, PNG for imagery and charts. Palette: `#101D2B`, `#183D52`, `#43C4C1`, `#F0A65B`, `#E7EDF2`, `#8FA5B5`.

| ID | Asset | File | Source of truth | Notes |
|---|---|---|---|---|
| A | Hero | `hero.png` | Real frame triple from the test cache | Middle frame visibly labelled "synthetic" |
| B | Problem illustration | `temporal-gap.svg` | Schematic | Labelled schematic; no imagery that looks observed |
| C | System architecture | `system.svg` | `src/sattsr/` | Shows optional paths as optional |
| D | Model architecture | `model.svg` | `src/sattsr/models/` | Four stages of section 2, with channel counts |
| E | Methodology | `methodology.svg` | Pipeline and protocol code | Data → split → pre-register → score → decide |
| F | Reconstruction comparison | `comparison-goes-1min.png`, `comparison-insat-fani.png` | Caches and checkpoints | Inputs, truth, linear, Farneback, SatTSR, error maps; shared scales and colour bars; provenance JSON beside each PNG |
| F2 | Uncertainty example | `uncertainty.png` | `var_s*` checkpoints, 10-min GOES | Separate figure; different model from F |
| G | Result charts | `mae.png`, `per-seed.png` | Result summaries | New script; keeps s1337 marked |
| H | Dashboard screenshots | `dashboard-*.png` | Running app, `insat-cyclone-fani` run | Captured by a script that clicks from the landing page, so the 404 is not triggered and no app code changes. No new dependency is expected (Node's built-in WebSocket to Chrome) |

**Case selection for F (to prevent cherry-picking):** choose by a rule stated in the caption, for example the triplet with the **median** model MAE and the one at the **90th percentile**, read from the report's per-sample list. The Fani day (2019-05-02) is a pinned **test** day for `insat_v4` (`configs/insat_v4.yaml`), so it is held out, but it is a hand-chosen case and would be captioned as illustrative, single seed.

## 10. Risks and unresolved questions

### Risks

| Risk | Mitigation |
|---|---|
| Figures can be regenerated only with local data and weights | State it in each provenance file; commit the rendered output |
| A striking panel is read as typical performance | Rule-based case selection; show a weak case too |
| Visual gain is hard to see at 1-minute spacing (margin 0.05 K) | Rely on error maps and state the small absolute margin |
| Moving content out of the README breaks links | Link check in Phase 6 |
| Python environment for figure scripts differs from the reader's | Keep scripts optional; no new runtime dependency |

### Claims that remain uncertain

- Cause of the s1337 overwrite (consistent with a smoke test; not proven).
- Himawari results (exploratory; not pre-registered).
- NEdT noise floor, and therefore "little headroom" at 0.14 K.
- Any accuracy at 7.5-minute output or for 9-frame densification (never measured).
- Numbers labelled **Doc** above were not recomputed from raw outputs.

### Decisions needed from you

1. **Fix items 1–3 of section 0 now, in a small separate PR, before the redesign?** Recommended: yes. They are factual errors on the public page.
2. **May compact copies of the aggregate metrics from `reports/` be committed under `docs/results/`?** `reports/` itself would not be edited. Recommended: yes; without it, claims 4.1 cannot be checked from a clone.
3. **`/dashboard` 404:** leave as is and report it, or fix in a separate code PR? It is outside the documentation scope.
4. **License:** which one, if any? Until then the README will not state one.
5. **`h2-gap10` citation:** link the `prereg-h2-gap10` tag instead of the missing file, or remove the mention? PR #10 stays unmerged either way.
6. **Citation entry:** which author names and order should section 14 use?
7. **Landing page claims (items 13–14):** open a separate task for them?

## 11. INSAT imagery inventory

**Status of everything listed here: redistribution permission unconfirmed, on hold.** This records where the imagery is. It is not a finding that any terms have been broken. Nothing was deleted, changed or removed from history. The data terms are summarised in section 13 of [the plan](README_REDESIGN_PLAN.md).

### 11.1 What was inspected

- Every image, document, HTML, SVG, CSS and JavaScript file reachable from the public remote's branches, tags and pull-request refs, including files since deleted.
- Images embedded in the PPTX, DOCX and PDF files (13 PDF versions, 11 of them the paper), and data-URI images in text files.
- Each distinct image of at least 120 px was viewed on contact sheets. The current project-report PDF was also rendered page by page, because it has no embedded raster.
- No raw data file (`.npy`, `.nc`, `.h5`, `.zip`) is present in that history.
- Imagery was identified from file names, source code, labels and content. All INSAT imagery found shows Cyclone Fani (May 2019).

Not inspected: images under 120 px (icons), issue or pull-request attachments, forks, and local branches that were never pushed.

### 11.2 Where it is

| Location | Files | Kind |
|---|---|---|
| `web/frontend/src/assets/landing/fani/` | `observed-0415.jpg`, `observed-0445-full.webp`, `observed-0515.jpg`, `reconstructed-0445.jpg`, `synthetic-0445-full.webp` | observed frames and model output, shown on the landing page |
| `web/static/assets/` | built copies of the same five | committed build served by the app |
| `docs/presentation/presentation_assets/` | `dashboard_fani.png`, `dashboard_player.png`, `frame_0115_observed.png`, `frame_0145_observed.png`, `frame_0145_synthetic.png`, `frame_0215_observed.png` | screenshots and frames |
| `docs/presentation/Final_Project_Presentation.pptx` | five embedded images, on slides 3, 4 and 7 (slides 1, 2 and 5 once PR #17 is merged) | copies of the above |
| `docs/presentation/slide_previews/` | `slide-03.png`, `slide-04.png`, `slide-07.png` (file names do not change) | slide renders containing the imagery |
| `docs/paper/figures/fig6_fani_panel.png` | one six-panel figure | inputs, truth, Farneback, model output, difference |
| `docs/paper/SatTSR_IEEE_Paper.pdf` | page 8, current file and ten earlier versions in history | the same figure embedded |
| `docs/paper/SatTSR_IEEE_Paper.html`, `paper_body.html` | reference `fig6_fani_panel.png` | link, not a copy |

All of these are on `main`. The landing assets date from commit `7a27f5a` (2026-12-12) and the documents from `2316708` (2026-12-15). They are also reachable from the open pull-request branches, from earlier pull-request refs and from the tags `v0.1.0` and `prereg-h2-gap10`. The two `feat/sattsr-*` branches do not contain them.

### 11.3 Where none was found

- `README.md` and `docs/figures/`.
- `docs/report/`: the EDI report (DOCX and PDF) and the project report PDF contain diagrams and charts only.
- Deleted `frontend-v2/` screenshots in history: they show the generated demo scene or mock data.
- The other landing images: GOES-19 frames, NASA Earth imagery, ground photographs and a generated illustration. Their own licences were not assessed.
- `fig7_fani_series` and the other paper figures are charts of metrics, not imagery.

### 11.4 What removal would and would not do

Removing files in a new commit takes them off the current tree only. They stay reachable through history, both tags and pull-request refs. Removing them from those would need a history rewrite and, for pull-request refs, a request to GitHub. Neither is proposed without your approval.

### 11.5 A related labelling note

The acknowledgements in `README.md`, the EDI report's results chart and slides 7 and 9 of the presentation (5 and 7 once PR #17 is merged) say "INSAT-3DR/3DS". The data used is INSAT-3DR (product `3RIMG`). `docs/claims-audit.md` already records this label as wrong where it appears in the paper figures. The README wording is corrected in the rewrite; the historical deliverables are not edited.
