# SatTSR — Satellite Thermal Super-Resolution

[![CI](https://github.com/ArnavJakate007/EDI_SEM3/actions/workflows/ci.yml/badge.svg)](https://github.com/ArnavJakate007/EDI_SEM3/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.11%2B-blue)
![License](https://img.shields.io/badge/license-MIT-green)

> **Synthesise missing geostationary thermal-IR frames** between any two real
> observations — turning a 10-minute imager into an effective 1-minute feed
> using a learned optical-flow interpolator (IFNet).

Trained on GOES-19 and Himawari-8; fine-tuned and evaluated on **INSAT-3DR/3DS**
over the Indian Ocean basin.  Synthetic frames are always flagged `synthetic=1`
in the output NetCDF and are decision-support augmentation only.

---

## Quickstart

```bash
# 1. Clone
git clone https://github.com/ArnavJakate007/EDI_SEM3.git
cd EDI_SEM3

# 2. Create virtualenv (Python 3.11+)
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 3. Install
pip install -e ".[dev]"

# 4. Configure environment (INSAT download only — skip for GOES-19)
cp .env.example .env             # edit MOSDAC_USER / MOSDAC_PASS if needed

# 5. Run the test suite
pytest tests/ -q -m "not slow"

# 6. Start the web dashboard
python -m uvicorn web.app:app --reload
# → open http://localhost:8000
```

---

## Tech stack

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

---

## Architecture overview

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
├── experiments/         # Run logs, frozen split manifests, configs
│
├── web/
│   ├── app.py           # FastAPI application
│   ├── frontend/        # React/TypeScript source
│   └── static/          # Pre-built frontend (served by FastAPI)
│
├── tests/               # pytest suite (mirrors src/sattsr structure)
├── docs/                # Pre-registration docs, result reports, paper
└── research_notes/      # Literature notes
```

---

## Commands reference

| Task | Command |
|------|---------|
| Install (dev) | `pip install -e ".[dev]"` |
| Install (download extras) | `pip install -e ".[dev,download]"` |
| Run all fast tests | `pytest tests/ -q -m "not slow"` |
| Run full test suite | `pytest tests/ -q` |
| Lint | `ruff check src/ scripts/` |
| Format | `ruff format src/ scripts/` |
| Train (GOES-19) | `python scripts/train_goes.py --config configs/paper_classical.yaml --seed 1337` |
| Train (1-min arms) | `python scripts/train_1min.py --seed 1337 --device cuda` |
| Evaluate H1′ | `python scripts/evaluate_h1prime.py` |
| Build 1-min index | `python scripts/build_1min_index.py` |
| Freeze split | `python scripts/freeze_1min_split.py` |
| Start API server | `uvicorn web.app:app --reload` |
| Frontend dev server | `cd web/frontend && npm run dev` |
| Frontend production build | `cd web/frontend && npm run build` |

---

## Data

| Sensor | Cadence | Region | Used for |
|--------|---------|--------|----------|
| GOES-19 Band 13 (10.3 µm) | 10 min / 1 min | Americas | Training & primary evaluation |
| Himawari-8 Band 13 | 10 min | Asia-Pacific | Cross-sensor generalisation |
| INSAT-3DR TIR1 | 30 min | Indian Ocean | Fine-tuning & case studies |

GOES-19 data is fetched via the public NOAA S3 bucket (no credentials required).
INSAT data requires a [MOSDAC](https://mosdac.gov.in) account; set `MOSDAC_USER`
and `MOSDAC_PASS` in your `.env`.

---

## Hypotheses & results

| ID | Description | Status |
|----|-------------|--------|
| H1′ (mesoscale) | IFNet beats Farneback on mesoscale GOES-19 test set | ✅ Passed 3/3 seeds |
| H1-1min | IFNet beats Farneback at 1-min cadence | 🔄 In progress |
| G2–G4 | Generalisation to Himawari-8, INSAT-3DR | ✅ See `docs/` |

Pre-registration docs live in `docs/` alongside result reports.

---

## Citation

If you use SatTSR in your work, please cite:

```
Jakate, A. (2026). SatTSR: Cross-sensor temporal super resolution for
geostationary thermal imagery. EDI Semester 3 Project.
```

---

## License

MIT — see [LICENSE](LICENSE).  
⚠️ **Note:** This license covers the SatTSR code only. Satellite data products
(GOES-19, INSAT-3DR) are subject to their respective agency terms of use.
