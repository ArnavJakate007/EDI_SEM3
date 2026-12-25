# Commands

Run from the repository root.

## Works from a fresh clone

| Task | Command |
|---|---|
| Install | `pip install -e ".[dev]"` |
| Install with download extras | `pip install -e ".[dev,download]"` |
| Fast tests | `pytest tests/ -q -m "not slow"` |
| Full tests | `pytest tests/ -q` |
| Lint and format check | `ruff check .` and `ruff format --check .` |
| Synthetic demo (linear blend, not the model) | `python scripts/demo_synthetic.py` |
| Command-line help | `sattsr --help` |
| Start the web app | `uvicorn web.app:app --reload`, then http://localhost:8000 |
| Front-end development server | `cd web/frontend && npm install && npm run dev` |
| Front-end production build | `cd web/frontend && npm run build` |
| Redraw the result charts from `docs/results/` | `python scripts/make_result_charts.py` |
| Redraw the diagrams and badges | `python scripts/make_diagrams.py` |

## Needs data or weights that are not in the repository

| Task | Command | Needs |
|---|---|---|
| Download GOES-19 data | `python scripts/download_goes19.py` | download extras |
| Train a 1-minute model | `python scripts/train_1min.py --seed 1337 --device cuda` | frame cache, GPU |
| Freeze the 1-minute split | `python scripts/freeze_1min_split.py` | frame cache |
| Evaluate H1′ | `python scripts/evaluate_h1prime.py` | frame cache, checkpoints |
| Calibration evaluation | `python scripts/calibration_eval.py` | frame cache, checkpoints |
| Comparison figures | `python scripts/make_comparison_figures.py` | frame cache, checkpoints |
| Hero image | `python scripts/make_hero.py` | frame cache; downloads one full-disk file from NOAA |
| Export result summaries | `python scripts/export_result_summaries.py` | evaluation reports, frame cache |
| Dashboard screenshots | `node scripts/capture_dashboard.mjs <run-id> [port]` | a running server with that run, Chrome |

`scripts/make_readme_figures.py` draws the older figures in `docs/figures/`, which are kept.
