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
    Synthesise missing geostationary thermal-IR frames using a learned optical-flow interpolator — turning a 10-minute imager into an effective 1-minute feed.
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
    <li><a href="#about-the-project">About The Project</a></li>
    <li><a href="#built-with">Built With</a></li>
    <li>
      <a href="#getting-started">Getting Started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
      </ul>
    </li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#architecture">Architecture</a></li>
    <li><a href="#data">Data</a></li>
    <li><a href="#hypotheses--results">Hypotheses & Results</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

---

## About The Project

Geostationary satellites like GOES-19 and INSAT-3DR capture thermal-IR imagery on 10–30 minute cadences — too slow to track fast-moving convective systems, tropical cyclones, or fog boundaries. **SatTSR** bridges that gap by learning to interpolate physically plausible intermediate frames from just two real observations.

Key properties:
- **IFNet backbone** — coarse-to-fine optical-flow interpolator (RIFE-style), adapted for single-channel thermal imagery
- **Sensor-agnostic** — trained on GOES-19, generalises to Himawari-8 and INSAT-3DR via fine-tuning
- **Honest evaluation** — all hypotheses pre-registered before test data is scored; synthetic frames are always flagged `synthetic=1` in output NetCDF
- **Decision-support only** — augmentation for forecaster situational awareness, never a replacement for real observations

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

# 4. Configure environment
cp .env.example .env             # edit MOSDAC_USER / MOSDAC_PASS if downloading INSAT data

# 5. Verify
pytest tests/ -q -m "not slow"
```

> **INSAT data** requires a free [MOSDAC](https://mosdac.gov.in) account. GOES-19 data is fetched from the public NOAA S3 bucket — no credentials needed.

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
# Train 1-minute GOES-19 arms (3 seeds, sequential)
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

# H1 verdict across all seeds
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
| Train (1-min arms) | `python scripts/train_1min.py --seed 1337 --device cuda` |
| Evaluate H1′ | `python scripts/evaluate_h1prime.py` |
| Freeze split | `python scripts/freeze_1min_split.py` |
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
| Himawari-8 Band 13 | 10 min | Asia-Pacific | Cross-sensor generalisation |
| INSAT-3DR TIR1 | 30 min | Indian Ocean | Fine-tuning & case studies |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Hypotheses & Results

All hypotheses are pre-registered in `docs/` before any test data is scored.

| ID | Description | Status |
|----|-------------|--------|
| H1′ (mesoscale) | IFNet beats Farneback on mesoscale GOES-19 test set | ✅ Passed 3/3 seeds |
| H1-1min | IFNet trained at 1-min cadence beats Farneback on MAE & RMSE | ✅ Confirmed 3/3 seeds — ΔMAE +0.191 K, ΔRMSE +0.321 K, ΔPSNR +7.5 dB; 11/11 weeks won |
| G2–G4 | Generalisation to Himawari-8 and INSAT-3DR | ✅ See `docs/` |
| Himawari generalisation sweep | IFNet trained on Himawari-8 beats Farneback 3/3 seeds | ✅ Confirmed 3/3 seeds — ΔPSNR +0.63/+0.51/+0.54 dB (mean +0.56 dB); model 38.56 dB vs Farneback 37.99 dB |
| Calibration rerun | Variance head calibrated (z-spread ∈ [0.90,1.10], cal. error < 0.20 K) in ≥2/3 seeds | ✅ Replicates 2/3 seeds — seed 2024: 0.060 K / z=0.957; seed 7: 0.065 K / z=0.989; seed 1337: 0.106 K / z=0.891 (z just below band) |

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
- [ ] Public model weights release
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
