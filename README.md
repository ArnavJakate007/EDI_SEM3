# SatTSR

**Cross-Sensor Temporal Super-Resolution for Geostationary Thermal-Infrared Imagery**

<p align="center">
  <img src="docs/assets/hero-sattsr.png" width="100%" alt="SatTSR: two observed GOES-19 infrared frames with a synthesised frame between them, labelled synthetic, beside a false-colour GOES-19 full disk">
</p>

[![CI](https://github.com/ArnavJakate007/sattsr-thermal-interpolation/actions/workflows/ci.yml/badge.svg)](https://github.com/ArnavJakate007/sattsr-thermal-interpolation/actions/workflows/ci.yml)
![Python 3.11+, PyTorch, FastAPI, React](docs/assets/tech-badges.svg)

A sensor-adapted temporal super-resolution framework evaluated across GOES-19, Himawari-8 and INSAT-3DR, with models trained or fine-tuned for individual sensor domains rather than a single universal cross-sensor model. It synthesises the thermal-infrared frame between two real satellite scans and marks it as synthetic.

**Headline result.** On held-out 1-minute GOES-19 data, mean PSNR is **+2.59 dB above linear interpolation** (pre-registered; three seeds recorded, one checkpoint since overwritten). The absolute gain is small: mean absolute error falls from 0.190 K to 0.140 K.

[Results](#reconstruction-results) · [Model](#model-architecture) · [Quickstart](#installation-and-quickstart) · [Limitations](#limitations-and-future-work) · [Documentation](#documentation-and-references)

---

## The problem

A geostationary imager revisits a scene at a fixed interval. Whatever the cloud tops do between two scans is not observed.

<p align="center">
  <img src="docs/assets/problem-observation-gap.svg" width="720" alt="Conceptual timeline: two observed scans with an unobserved instant between them, and SatTSR synthesising that frame and flagging it as synthetic">
</p>

Reconstructing the missing instant gives a denser image sequence. It does not create new observations: every synthesised frame is an estimate, and is labelled as one.

## Our approach

| Stage | What happens |
|---|---|
| **Input** | Two brightness-temperature frames of the same scene, and the target time between them |
| **Output** | One frame at that time, written to NetCDF with `synthetic=1`; optionally a per-pixel uncertainty |
| **Motion** | Classical Farneback optical flow gives a first estimate of where clouds moved |
| **Correction** | A small network (IFNet) refines the motion and blends the two warped frames; RefineNet adds a bounded correction |
| **Sensors** | One model per sensor domain: trained on GOES-19, fine-tuned for INSAT-3DR, retrained for Himawari-8 |

The research question is narrow: **does a learned correction on top of classical optical flow beat strong simple baselines, under rules fixed before the test data was scored?**

## System architecture

<p align="center">
  <img src="docs/assets/system-architecture.svg" width="720" alt="System diagram: sensor readers build a frame cache; training and evaluation read it; inference writes flagged NetCDF products served by FastAPI to a React dashboard">
</p>

Sensor-specific readers regrid each scan to a common grid and cache it in kelvin. Training and evaluation read the cache. Inference fills missing pixels, tiles the field, runs the model and writes a product that the dashboard serves.

## Model architecture

<p align="center">
  <img src="docs/assets/model-architecture.svg" width="720" alt="Model diagram: Farneback flow is scaled to the target time, refined by three IFBlocks, the two warped frames are fused by a mask, and RefineNet adds a residual; an optional head predicts variance">
</p>

- **Optical flow.** Farneback flow is computed in both directions and scaled to the target time. A learned RAFT-lite variant was tested and did worse. The configuration default is `raft`; the headline experiments set `classical`.
- **IFNet.** Three blocks, coarse to fine, correct the flow and a blending mask.
- **RefineNet.** A two-level U-Net adds a residual limited to ±0.5 of the normalised range.
- **Variance head (optional).** A small extra branch, present only in variance checkpoints.

## Reconstruction results

The samples below were not picked by eye. Test triplets were ordered by SatTSR's own error, and the **median** and **90th-percentile** cases are shown.

<p align="center">
  <img src="docs/assets/reconstruction-comparison.png" width="100%" alt="Held-out GOES-19 10-minute cases: inputs, observed middle frame, linear, Farneback and SatTSR reconstructions, absolute error maps and the error difference between Farneback and SatTSR">
</p>

**GOES-19, 10-minute spacing (H1′ test set, seed 1337).** Linear blending smears moving cloud edges. Farneback and SatTSR both follow the motion; SatTSR's mean error is about 0.1 K lower in these two cases, and the difference map shows that Farneback is still closer on many pixels.

<details>
<summary><b>Same comparison at 1-minute spacing</b> (H1-1min test set, seed 2024)</summary>
<p align="center">
  <img src="docs/assets/reconstruction-comparison-1min.png" width="100%" alt="Held-out GOES-19 1-minute cases with inputs, observed frame, three reconstructions and error maps">
</p>

At 1-minute spacing linear blending is already good, and Farneback is the weakest of the three.
</details>

Provenance for every panel: [10-minute](docs/assets/reconstruction-comparison.json), [1-minute](docs/assets/reconstruction-comparison-1min.json).

## Experimental results

### Accepted, pre-registered (GOES-19)

<p align="center">
  <img src="docs/assets/results/model-comparison.png" width="100%" alt="MAE, RMSE and PSNR of linear, Farneback, TV-L1 and SatTSR on the 1-minute and 10-minute mesoscale test sets, axes from zero">
</p>

| | H1-1min | H1′ |
|---|---|---|
| Spacing | 1 minute | 10 minutes, mesoscale |
| Test triplets | 3,273 | 356 |
| MAE (K), linear | 0.190 | 1.575 |
| MAE (K), Farneback | 0.331 | 0.949 |
| **MAE (K), SatTSR** | **0.140** | **0.872** |
| PSNR margin vs linear (dB) | +2.59 | +4.62 |
| PSNR margin vs Farneback (dB) | +7.51 | +0.75 |

SatTSR values are means of seeds 1337, 2024 and 7. The two columns are different test sets and are not comparable with each other. At 1 minute, Farneback is weaker than linear blending, so **the margin over linear is the informative one**.

### Every seed, including the hypothesis that failed

<p align="center">
  <img src="docs/assets/results/seed-consistency.png" width="100%" alt="Per-seed MAE margin over Farneback with intervals: the original 10-minute H1 crosses zero and was rejected; H1 prime and H1-1min are positive in all seeds">
</p>

| Hypothesis | Question | Verdict |
|---|---|---|
| **H1** | 10-minute model beats Farneback on the 10-minute test | ❌ **Rejected**: 1 of 3 seeds. A post-hoc re-run traced it to a missing-data fill deviation; the verdict stands |
| **H1′** | Same models on a new mesoscale hold-out | ✅ Accepted, 3 of 3 (MAE margin +0.075 to +0.079 K) |
| **H1-1min** | Trained and tested at 1-minute spacing, vs Farneback | ✅ Accepted, 3 of 3 (+0.19 K, 11 of 11 weeks); seed 1337 checkpoint later overwritten |
| **H2-1min** | Beats linear blending on PSNR at 1 minute | ✅ Accepted (mean +2.59 dB); holds on seeds 2024 and 7 alone |
| **H2 / H2′** | Classical flow beats learned RAFT-lite | ✅ Accepted (mean PSNR margin +1.24 dB; +1.05 dB on the new hold-out) |
| **H4′** | A 408,560-parameter model is non-inferior to the 1,126,544-parameter one | ✅ Accepted, 3 of 3 seeds |

<p align="center">
  <img src="docs/assets/results/performance-improvement.png" width="100%" alt="PSNR margin of SatTSR over linear blending and over Farneback for three test sets, one dot per seed">
</p>

### Uncertainty

<p align="center">
  <img src="docs/assets/results/uncertainty-calibration.png" width="100%" alt="Reliability diagrams for three variance-head seeds: predicted standard deviation against observed RMSE, for all pixels and for cold cloud">
</p>

The pre-registered calibration rule was met by **2 of 3 seeds**; seed 1337 missed it (z-spread 0.891, lower limit 0.90). In the most uncertain cold-cloud pixels, seeds 2024 and 7 **underestimate** their error, so σ should not be read as a bound.

<details>
<summary><b>Predicted σ beside actual error</b> (seed 1337, median and 90th-percentile cases)</summary>
<p align="center">
  <img src="docs/assets/results/uncertainty-cases.png" width="100%" alt="Observed frame, synthesis, predicted standard deviation and absolute error for two held-out cases">
</p>
</details>

### Second sensor: INSAT-3DR (confirmatory, 30-minute spacing)

| Test | Result across seeds 7 / 1337 / 2024 | Verdict |
|---|---|---|
| Fine-tuned model vs Farneback, MAE margin | +0.107 / +0.123 / +0.112 K | ✅ Accepted |
| Fine-tuned vs GOES-trained model without fine-tuning, PSNR margin | +0.403 / +0.384 / +0.404 dB | ✅ Accepted |
| Classical flow vs RAFT-lite, PSNR margin | +0.221 / +0.107 / +0.137 dB | ✅ Accepted |

Ten test days per seed, so intervals are indicative. Records: [multi-seed](docs/insat-multiseed-result.md), [RAFT ablation](docs/insat-raft-multiseed-result.md). No INSAT imagery is reproduced here.

### Exploratory and unfinished

| Study | Status |
|---|---|
| [Himawari-8 retrain](docs/himawari-sweep-result.md) | Exploratory, **not** pre-registered: PSNR margin vs Farneback +0.634 / +0.515 / +0.536 dB |
| [G2: convective predictability](docs/g2-result.md) | Amended; three criteria pass, the fourth fails |
| [G3: predicting convective growth](docs/g3-result.md) | Undecided (r = 0.487, between the stop and proceed thresholds) |
| [G4: multi-spectral input](docs/g4-result.md) | Incomplete; the CNN arm was not run |

Exact values and per-sample tables: [docs/results/](docs/results/README.md).

## Dashboard

A FastAPI service with a React front end plays observed and synthesised frames. The screenshots show a run on a held-out GOES-19 day with a variance checkpoint; the figures on screen describe that one day and are not a study result.

<p align="center">
  <img src="docs/assets/dashboard/overview.png" width="100%" alt="SatTSR dashboard overview: run summary, frame player on a synthetic frame and metadata panels">
</p>

| Satellite view (synthetic frame) | Where SatTSR or Farneback is closer |
|---|---|
| <img src="docs/assets/dashboard/satellite-view.png" alt="Full-frame view of a synthesised GOES-19 frame, labelled synthetic"> | <img src="docs/assets/dashboard/comparison.png" alt="Advantage overlay comparing SatTSR with Farneback against the held-out observation"> |
| **Predicted uncertainty overlay** | **Per-frame metrics** |
| <img src="docs/assets/dashboard/confidence.png" alt="Uncertainty overlay on a synthesised frame"> | <img src="docs/assets/dashboard/metrics.png" alt="Metrics panel: PSNR margin over Farneback for each held-out frame"> |

Features: frame playback at original or interpolated cadence; error, advantage, uncertainty and flow overlays; pixel inspection; NetCDF, SVG and PNG export. Start it with `uvicorn web.app:app`, open http://localhost:8000, and reach the dashboard from the landing page (typing `/dashboard` as an address currently returns 404).

## Technology stack

| Layer | Tools |
|---|---|
| Model and training | Python 3.11+, PyTorch |
| Scientific data | NumPy, SciPy, pandas, xarray, netCDF4, pyproj, OpenCV, scikit-image |
| Command line and config | Typer, Pydantic, YAML |
| Service | FastAPI, Uvicorn |
| Front end | React, TypeScript, Vite, D3, Chart.js, Leaflet |
| Quality | pytest, Ruff, Vitest, GitHub Actions |

## Installation and quickstart

```bash
git clone https://github.com/ArnavJakate007/sattsr-thermal-interpolation.git
cd sattsr-thermal-interpolation
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
```

**None of these runs the trained model**, because its weights are not released.

| Task | Command |
|---|---|
| Run the tests | `pytest tests/ -q -m "not slow"` |
| Redraw the result charts from public data | `python scripts/make_result_charts.py` |
| Demo: linear blend of random noise | `python scripts/demo_synthetic.py` |
| Install download extras | `pip install -e ".[dev,download]"` |
| Download GOES-19 data | `python scripts/download_goes19.py` |

The full command list is in [docs/commands.md](docs/commands.md).

## Repository structure

```text
src/sattsr/     models, data, training, losses, evaluation, inference, sensor readers
configs/        named experiment configurations
scripts/        data download, training, evaluation and figure generators
experiments/    frozen split manifests and study records
web/            FastAPI app, React source (frontend/) and the built front end (static/)
tests/          pytest suite
docs/           pre-registrations, results, paper, figures and assets
```

## Limitations and future work

**Limitations**

- **Weights and evaluation reports are not released.** The published summaries make the numbers traceable, not independently reproducible: model errors cannot be recomputed from this repository ([reproducibility](docs/reproducibility.md)).
- **One checkpoint is unverifiable.** The 1-minute seed-1337 file was overwritten after scoring.
- **Narrow data.** GOES-19 mesoscale scenes, weighted towards active weather; one thermal band; 8 to 11 test weeks, so intervals are indicative.
- **Missing regimes.** The 1-minute test set has no cyclonic scenes, only 50 growing-cooling cases and no vigorous ones. The 10-minute mesoscale set has neither growing nor vigorous cases.
- **Small absolute gains.** 0.05 K over linear at 1 minute; about 0.08 K over Farneback at 10 minutes.
- **Untested uses.** Densifying a 10-minute sequence to 1-minute resolution (nine frames per gap) has not been validated.
- **Not operational.** No forecasting or warning value is claimed or tested.

**Future work**

- Release weights with their recorded hashes.
- Test on scenes with rapid convective growth and on more sectors.
- Validate multi-frame densification.
- Complete the registered or unfinished studies.

## Documentation and references

| Topic | Where |
|---|---|
| Result summaries and how they were calculated | [docs/results/](docs/results/README.md) |
| Checkpoint hashes, verification levels, data terms | [docs/reproducibility.md](docs/reproducibility.md) |
| Glossary | [docs/glossary.md](docs/glossary.md) |
| Commands | [docs/commands.md](docs/commands.md) |
| Main result records | [H1-1min](docs/h1-1min-result.md) · [H1′](docs/h1prime-result.md) · [H1, H2](docs/test-result.md) · [calibration](docs/calibration-rerun-result.md) · [TV-L1](docs/tvl1-baseline-result.md) |
| Claims audit | [docs/claims-audit.md](docs/claims-audit.md) |
| Paper draft | [docs/paper/](docs/paper/) |
| Contributing | [CONTRIBUTING.md](CONTRIBUTING.md): register a hypothesis in `docs/` before scoring test data |

**Built and reused.** IFNet is adapted from [RIFE](https://github.com/megvii-research/ECCV2022-RIFE) (ECCV 2022); the classical baseline is OpenCV's Farneback flow. The sensor pipeline, frozen splits, pre-registration workflow, provenance flag, variance head and dashboard are this project's work.

**Data.** GOES-19: [NOAA GOES-R](https://www.goes-r.gov/). Himawari-8: Japan Meteorological Agency. INSAT-3DR product `3RIMG_L1C_ASIA_MER`, DOI `10.19038/SAC/10/3RIMG_L1C_ASIA_MER`; Data Source MOSDAC/SAC/ISRO, https://mosdac.gov.in. Each product is subject to its agency's terms.

**Author.** Arnav Jakate, [@ArnavJakate007](https://github.com/ArnavJakate007). No license has been chosen for this repository yet.

## Model weights

Trained checkpoints are **not yet released**. Their recorded SHA-256 hashes are in [docs/reproducibility.md](docs/reproducibility.md#checkpoint-hashes).
