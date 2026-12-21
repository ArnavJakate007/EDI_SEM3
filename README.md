<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
[![CI][ci-shield]][ci-url]
[![Python][python-shield]][python-url]
[![License][license-shield]][license-url]
[![Issues][issues-shield]][issues-url]
[![Forks][forks-shield]][forks-url]
[![Stars][stars-shield]][stars-url]

<br />
<div align="center">
  <h1 align="center">SatTSR</h1>
  <p align="center">
    <strong>Satellite Thermal Super-Resolution</strong><br/>
    Learn to synthesise missing geostationary thermal-IR frames from two real observations, using an optical-flow interpolator trained on GOES-19 10-minute data.
    <br /><br />
    <a href="https://github.com/ArnavJakate007/EDI_SEM3/issues/new?labels=bug&template=bug_report.md">Report Bug</a>
    &middot;
    <a href="https://github.com/ArnavJakate007/EDI_SEM3/issues/new?labels=enhancement">Request Feature</a>
  </p>
</div>

---

<!-- TABLE OF CONTENTS -->
<details>
  <summary>Table of Contents</summary>
  <ol>
    <li><a href="#results-at-a-glance">Results at a glance</a></li>
    <li><a href="#about-the-project">About The Project</a></li>
    <li><a href="#built-with">Built With</a></li>
    <li><a href="#built-vs-reused">Built vs Reused</a></li>
    <li><a href="#glossary">Glossary</a></li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
        <li><a href="#quick-demo">Quick Demo</a></li>
      </ul>
    </li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#architecture">Architecture</a></li>
    <li><a href="#data">Data</a></li>
    <li><a href="#hypotheses--results">Hypotheses & Results</a></li>
    <li><a href="#model-weights">Model Weights</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

---

## Results at a glance

**The problem.** Geostationary satellites like GOES-19 observe the same scene every 10 minutes. Fast-moving weather events (convective cells, fog boundaries) can change substantially between frames. This project asks whether a learned model can synthesise a physically plausible intermediate frame from two real ones.

**The baseline.** Farneback optical flow (OpenCV) is the simplest non-trivial method: estimate motion between two frames, warp the earlier one halfway. It is competitive at short time gaps.

**What worked.** When trained and tested on **1-minute GOES-19 data** (predicting the frame at the midpoint of a 2-minute gap): model MAE 0.14 K, Farneback MAE 0.33 K, **ΔMAE +0.19 K** in the model's favour, 11 of 11 test weeks won, 3 of 3 seeds consistent. ΔPSNR is +7.5 dB on a 150 K range (see note below).

**The dB note.** A 7.5 dB PSNR gap sounds large. It reflects Farneback failing hard at 1-minute displacements — sub-pixel motion means warp artefacts dominate. The kelvin number (+0.19 K MAE) is the operationally relevant figure.

**What was not tested.** 10-minute to 1-minute densification (e.g. producing 9 intermediate frames) was **not tested end-to-end**. The model predicts one midpoint frame from two frames 2 minutes apart. Prior old claim ("10-minute imager into an effective 1-minute feed") has been removed because it was not tested.

**What failed or is unfinished.** The original H1 test (model on 10-minute training data, scored on 1-minute gaps) was rejected in 1 of 3 seeds. The G3 downstream-forecast test found no estimator that clears the pre-registered threshold. G4 is incomplete (the CNN arm was never run). These are described in the Hypotheses table below.

| Status | Detail |
|--------|--------|
| Works | 1-min interpolation: ΔMAE +0.19 K, 3/3 seeds, 11/11 weeks |
| Works | Generalises to Himawari-8 without retraining: ΔPSNR +0.56 dB mean |
| Works | Variance head: calibration replicates 2/3 seeds (z-spread 0.957–0.989) |
| Failed | H1 on 10-min training / 1-min test: rejected (1/3 seeds), distribution shift |
| Unfinished | G3 downstream forecast: CNN reaches r=0.487, threshold is 0.60, undecided |
| Unfinished | G4 multi-spectral: linear arm only, CNN arm not run |
| Not done | 10-min → 1-min densification (9 frames from one gap) untested end-to-end |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## About The Project

Geostationary satellites like GOES-19 and INSAT-3DR capture thermal-IR imagery on 10–30 minute cadences. **SatTSR** trains a learned optical-flow interpolator to predict the frame at the midpoint of a short time gap, given the two surrounding real frames.

**What was tested:**
- Predicting the midpoint frame in a 2-minute gap, trained on 1-minute GOES-19 data (H1-1min, confirmed).
- Predicting the midpoint frame in a ~20-minute gap, trained on 10-minute GOES-19 data (H1′, confirmed on mesoscale hold-out).
- Cross-sensor transfer to Himawari-8 without retraining (Himawari sweep, confirmed).
- Uncertainty calibration via a variance head (calibration rerun, replicates 2/3 seeds).

**What was not tested:**
- Densifying a 10-minute sequence to 1-minute resolution (this would require 9 consecutive predictions and was not evaluated).
- Operational real-time use: the model is trained on clean, cloud-free triplets weighted toward active weather sectors.

Key properties:
- **IFNet backbone** — coarse-to-fine optical-flow interpolator (RIFE-style), adapted for single-channel thermal imagery
- **Sensor-agnostic** — trained on GOES-19, generalises to Himawari-8; fine-tuning pipeline for INSAT-3DR
- **Honest evaluation** — all hypotheses pre-registered before test data is scored; synthetic frames are always flagged `synthetic=1` in output NetCDF
- **Decision-support only** — augmentation for forecaster situational awareness, not a replacement for real observations

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Built With

| Layer | Technology |
|-------|-----------|
| Core model | PyTorch — IFNet (coarse-to-fine optical-flow interpolator) |
| Classical baseline | OpenCV Farneback optical flow |
| Data pipeline | NumPy / xarray / pyproj |
| Web API | FastAPI + uvicorn |
| Frontend | React 18 + TypeScript + Vite |
| Config | Pydantic v2 + YAML |
| Testing | pytest |
| Linting | Ruff |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Built vs Reused

The model architecture (IFNet) is adapted from [RIFE](https://github.com/megvii-research/ECCV2022-RIFE). The classical baseline is OpenCV Farneback. Neither is original to this project.

**What is original** (based on `docs/invention-disclosure.md` and the code):

| Component | Where |
|-----------|-------|
| Pre-registration workflow: hypotheses written before test data is scored | `docs/*-preregistration.md` |
| Evaluation audit and leak fix: triplet provenance recorded per report | `src/sattsr/eval/`, evaluation-audit.md |
| Provenance flag writer: `synthetic=1` in every output NetCDF | `src/sattsr/infer/` |
| Cross-sensor pipeline: week-blocked stratified split, sensor-agnostic config | `configs/`, `src/sattsr/data/` |
| Calibration rerun: variance head + NLL training + pre-registered z-spread rule | `scripts/calibration_eval.py`, `docs/calibration-rerun-*.md` |

> **IP note:** `docs/invention-disclosure.md` is in a public repository. Speak to a patent attorney before making any filing based on this document.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Glossary

| Term | Meaning |
|------|---------|
| **H1** | The original hypothesis: model trained on 10-min data beats Farneback on 1-min test gaps. Rejected (1/3 seeds). |
| **H1′ (H1-prime)** | Replication of H1 on a mesoscale hold-out, using 10-min models on a 10-min task. Accepted 3/3 seeds. |
| **H1-1min** | New test: model trained and tested on 1-min data. Accepted 3/3 seeds. |
| **G2–G4** | Downstream and generalisation experiments (see Hypotheses table). G2 amended, G3 undecided, G4 incomplete. |
| **z-spread** | Standard deviation of standardised errors (error / predicted sigma). A well-calibrated model gives z-spread near 1.0. |
| **Sdot** | Rate-of-change of convective area in a mesoscale sector, used in G2/G3 predictability experiments. |
| **rho>=1** | Triplets where the convective growth rate exceeds 1 (fast-growing cells). The hardest subset for interpolation. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Getting Started

### Prerequisites

- Python 3.11+
- CUDA-capable GPU (recommended; CPU works for inference)
- Node.js 18+ (frontend only)

### Installation

```bash
# 1. Clone
git clone https://github.com/ArnavJakate007/EDI_SEM3.git
cd EDI_SEM3

# 2. Create virtualenv
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 3. Install (dev mode)
pip install -e ".[dev]"

# 4. Verify installation
pytest tests/ -q -m "not slow"
```

> **Data note:** No data is bundled. GOES-19 data is fetched from the public NOAA S3 bucket; INSAT-3DR requires a free [MOSDAC](https://mosdac.gov.in) account. See `scripts/download_goes19.py` and `scripts/download_insat3dr.py`. A synthetic demo is available without downloading any data (see Quick Demo below).

### Quick Demo

Run inference on two synthetic frames (no data download needed):

```bash
python scripts/demo_synthetic.py
```

This generates two synthetic brightness-temperature frames, runs the model (CPU), and prints MAE vs a linear baseline. Expected output:

```
synthetic demo: linear MAE 0.XXX K  model MAE 0.XXX K
(model weights not released — demo uses random weights; output is not meaningful)
```

> **Note:** Model weights are not yet released. The demo prints metrics but they reflect random weights, not trained ones. See [Model Weights](#model-weights).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Usage

### Web Dashboard

```bash
python -m uvicorn web.app:app --reload
# → open http://localhost:8000
```

The dashboard compares real frames against model-synthesised ones side-by-side, with per-frame metrics.

### Training

```bash
# Train 1-minute GOES-19 arms (3 seeds, sequential; requires downloaded data)
python scripts/train_1min.py --seed 2024 --device cuda
python scripts/train_1min.py --seed 7    --device cuda
python scripts/train_1min.py --seed 1337 --device cuda
```

### Evaluation

```bash
# Score a checkpoint against the frozen test split
python -m sattsr.cli evaluate \
  --config configs/paper_classical_1min.yaml \
  --checkpoint checkpoints/paper_classical_1min_s1337/best.pt \
  --out reports/h1_1min/test_clean_classical_1min_s1337.json \
  --split test

# H1-1min verdict across all seeds
python scripts/paired_seeds.py --reports reports/h1_1min --out reports/h1_1min/h1_verdict.md
```

### Full Commands Reference

| Task | Command |
|------|---------|
| Install (dev) | `pip install -e ".[dev]"` |
| Install (download extras) | `pip install -e ".[dev,download]"` |
| Fast tests | `pytest tests/ -q -m "not slow"` |
| Full test suite | `pytest tests/ -q` |
| Lint | `ruff check .` |
| Format | `ruff format .` |
| Synthetic demo | `python scripts/demo_synthetic.py` |
| Train (1-min arms) | `python scripts/train_1min.py --seed 1337 --device cuda` |
| Evaluate H1′ | `python scripts/evaluate_h1prime.py` |
| Freeze split | `python scripts/freeze_1min_split.py` |
| Calibration eval | `python scripts/calibration_eval.py` |
| Start API server | `uvicorn web.app:app --reload` |
| Frontend dev server | `cd web/frontend && npm run dev` |
| Frontend production build | `cd web/frontend && npm run build` |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Architecture

```
EDI_SEM3/
├── src/sattsr/          # Core Python library
│   ├── models/          #   IFNet interpolator, flow networks
│   ├── data/            #   dataset, triplets, splits, normalisation
│   ├── train/           #   training loop, checkpointing, fine-tuning
│   ├── eval/            #   metrics, baselines, benchmark, AMV
│   ├── infer/           #   inference pipeline, export, recursive
│   ├── io/              #   GOES-19 / Himawari-8 / INSAT-3DR readers
│   ├── geo/             #   grid, resampling utilities
│   ├── viz/             #   colourmap, frame visualisation
│   ├── cli.py           #   `sattsr` CLI entry-point
│   └── config.py        #   Pydantic config schema
│
├── configs/             # Named experiment configs (YAML)
├── scripts/             # Training, evaluation, data-fetch scripts
├── experiments/         # Run logs, frozen split manifests
│   └── archive/scripts/ # One-off scripts no longer in active use
│
├── web/
│   ├── app.py           # FastAPI application
│   ├── frontend/        # React/TypeScript source
│   └── static/          # Pre-built frontend (served by FastAPI)
│
├── tests/               # pytest suite (mirrors src/sattsr)
├── docs/                # Pre-registration docs, result reports
└── research_notes/      # Literature notes
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Data

| Sensor | Cadence | Region | Used for |
|--------|---------|--------|----------|
| GOES-19 Band 13 (10.3 µm) | 10 min / 1 min | Americas | Training & primary evaluation |
| Himawari-8 Band 13 | 10 min | Asia-Pacific | Cross-sensor generalisation (no retraining) |
| INSAT-3DR TIR1 | 30 min | Indian Ocean | Fine-tuning & case studies |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Hypotheses & Results

All hypotheses are pre-registered in `docs/` before any test data is scored. Each row links to the result document.

| ID | Description | Status | Result doc |
|----|-------------|--------|-----------|
| **H1** (10-min training, 1-min test) | Model trained on 10-min data beats Farneback on 1-min test gaps | ❌ Rejected — 1 of 3 seeds (seed 1337 only); distribution shift: model trained on 10× larger displacements than it was tested on | [docs/test-result.md](docs/test-result.md) |
| **H1′** (mesoscale replication) | Same 10-min models, rescored on a mesoscale hold-out at 10-min cadence | ✅ Accepted 3/3 seeds — ΔMAE +0.075–0.079 K, 9/10 test weeks won per seed | [docs/h1prime-result.md](docs/h1prime-result.md) |
| **H2** (classical vs RAFT flow) | Classical Farneback-guided flow beats learned RAFT-lite | ✅ Accepted — RAFT worse in every seed on every metric (mean PSNR −1.24 dB vs classical) | [docs/test-result.md](docs/test-result.md) |
| **H1-1min** (1-min training, 1-min test) | Model trained and tested on 1-min data beats Farneback | ✅ Confirmed 3/3 seeds — ΔMAE +0.19 K, ΔRMSE +0.32 K, ΔPSNR +7.5 dB; 11/11 weeks won. Note: large PSNR gap because Farneback fails badly at sub-pixel displacements. | [docs/h1-1min-result.md](docs/h1-1min-result.md) |
| **Himawari generalisation sweep** | Model trained on GOES-19, evaluated on Himawari-8 without retraining | ✅ Confirmed 3/3 seeds — ΔPSNR +0.63/+0.51/+0.54 dB (mean +0.56 dB) | [docs/himawari-sweep-result.md](docs/himawari-sweep-result.md) |
| **Calibration rerun** | Variance head calibrated (z-spread ∈ [0.90,1.10], cal. error < 0.20 K) in ≥2/3 seeds | ✅ Replicates 2/3 seeds — seed 2024: 0.060 K / z=0.957; seed 7: 0.065 K / z=0.989; seed 1337: 0.106 K / z=0.891 (z 0.009 below band) | [docs/calibration-rerun-result.md](docs/calibration-rerun-result.md) |
| **G2** (convective predictability, P1–P4) | Does the interpolation error correlate with scene growth rate? | ⚠️ Amended — P1–P3 pass, P4 fails as written (quiet-weather control unavailable). Not "passed". | [docs/g2-result.md](docs/g2-result.md) |
| **G3** (downstream forecast correlation) | Can a CNN predict convective growth from interpolation error? | ❓ Undecided — CNN reaches r=0.487, pre-registered thresholds are 0.40 (stop) and 0.60 (proceed); result falls between both rows | [docs/g3-result.md](docs/g3-result.md) |
| **G4** (multi-spectral input) | Do extra channels improve the G3 CNN? | ❌ Incomplete — linear arm only was run; CNN arm (the one the thresholds apply to) was not run | [docs/g4-result.md](docs/g4-result.md) |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Model Weights

Trained checkpoints are **not yet released**. To release them:

1. Upload each `best.pt` file to a [GitHub Release](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository).
2. Record the SHA-256 of each file: `sha256sum checkpoints/paper_classical_1min_s1337/best.pt`.
3. Add a table in this section with the checkpoint name, SHA-256, and release URL.
4. The SHA-256 in the release should match the one already embedded in each evaluation report (`config.provenance.checkpoint_sha256`).

Checkpoint SHA-256 hashes (from evaluation reports, pre-release):

| Checkpoint | SHA-256 (from eval report) |
|-----------|---------------------------|
| `paper_classical_1min_s1337/best.pt` | `2a99e26d5d2a78f52604546b5b7b9b8ed89cff0b517aec7aae0ae9cf273cb40e` |
| `paper_classical_1min_s2024/best.pt` | `c3f0455248ad57dc60bc5c50601e27ed737203a860eadaecbbee62e7b64e085d` |
| `paper_classical_1min_s7/best.pt` | `05568a77e7d6123c87d5428eb6e2554a3ac6d2607e047ca016c63c0bba48ee44` |
| `paper_himawari_s1337/best.pt` | `47349c7f0b5ecf8765bac50d395469023443c22c5d7d3a3dacae8a0a70fccb8b` |
| `paper_himawari_s2024/best.pt` | `1b57409101fde543dcb62d4a0a20470a7c1a076f7bf6c68b5989628036757cda` |
| `paper_himawari_s7/best.pt` | `822c3a55ffbca086f929606f291a962913a038adec4e19b97c2d021395d501cd` |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Roadmap

- [x] IFNet baseline on GOES-19 10-min cadence
- [x] Cross-sensor fine-tuning (Himawari-8, INSAT-3DR)
- [x] Web comparison dashboard
- [x] Pre-registered 1-min evaluation split
- [x] H1-1min verdict (confirmed 3/3 seeds)
- [x] Himawari-8 generalisation sweep (confirmed 3/3 seeds, mean ΔPSNR +0.56 dB)
- [x] Calibration rerun (replicates 2/3 seeds; NLL cost −0.11 dB PSNR)
- [ ] Release model weights (GitHub Release with SHA-256)
- [ ] G4 CNN arm (multi-spectral input, pre-registered but not run)
- [ ] 10-min → 1-min densification end-to-end evaluation
- [ ] INSAT-3DS support

See [open issues](https://github.com/ArnavJakate007/EDI_SEM3/issues) for the full list.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first — it covers branch naming, the pre-registration requirement for new hypotheses, and the PR checklist.

1. Fork the repo
2. Create a feature branch (`git checkout -b feat/your-feature`)
3. Commit your changes (`git commit -m 'feat: add your feature'`)
4. Push to the branch (`git push origin feat/your-feature`)
5. Open a Pull Request

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## License

Distributed under the MIT License. See [LICENSE](LICENSE) for details.

> ⚠️ This license covers the SatTSR **code** only. Satellite data products (GOES-19, INSAT-3DR) are subject to their respective agency terms of use.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Contact

Arnav Jakate — [@ArnavJakate007](https://github.com/ArnavJakate007)

Project link: [https://github.com/ArnavJakate007/EDI_SEM3](https://github.com/ArnavJakate007/EDI_SEM3)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Acknowledgments

* [RIFE / IFNet](https://github.com/megvii-research/ECCV2022-RIFE) — optical-flow interpolation architecture this work adapts
* [NOAA / GOES-R Series](https://www.goes-r.gov/) — open GOES-19 data
* [MOSDAC / ISRO SAC](https://mosdac.gov.in) — INSAT-3DR/3DS data
* [othneildrew/Best-README-Template](https://github.com/othneildrew/Best-README-Template) — README structure

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- MARKDOWN LINKS & IMAGES -->
[ci-shield]: https://github.com/ArnavJakate007/EDI_SEM3/actions/workflows/ci.yml/badge.svg
[ci-url]: https://github.com/ArnavJakate007/EDI_SEM3/actions/workflows/ci.yml
[python-shield]: https://img.shields.io/badge/python-3.11%2B-blue
[python-url]: https://www.python.org/
[license-shield]: https://img.shields.io/badge/license-MIT-green
[license-url]: https://github.com/ArnavJakate007/EDI_SEM3/blob/main/LICENSE
[issues-shield]: https://img.shields.io/github/issues/ArnavJakate007/EDI_SEM3
[issues-url]: https://github.com/ArnavJakate007/EDI_SEM3/issues
[forks-shield]: https://img.shields.io/github/forks/ArnavJakate007/EDI_SEM3
[forks-url]: https://github.com/ArnavJakate007/EDI_SEM3/network/members
[stars-shield]: https://img.shields.io/github/stars/ArnavJakate007/EDI_SEM3
[stars-url]: https://github.com/ArnavJakate007/EDI_SEM3/stargazers
