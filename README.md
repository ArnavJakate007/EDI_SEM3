# sattsr — Cross-Sensor Temporal Super Resolution for Geostationary Thermal Imagery

[![CI](https://github.com/ArnavJakate007/EDI_SEM3/actions/workflows/ci.yml/badge.svg)](https://github.com/ArnavJakate007/EDI_SEM3/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/python-3.11%2B-blue)

Given two real geostationary thermal-IR observations, `sattsr` synthesises the frames
between them, so an imager that scans every 10 or 30 minutes yields a denser effective
sequence (30 → 15 → 7.5 min). It is trained on GOES-19 and Himawari-8, then fine-tuned
and evaluated on **INSAT-3DR/3DS** over the Indian Ocean basin.

Synthetic frames are always flagged `synthetic=1` in the output NetCDF. They are
decision-support augmentation, never a substitute for real observations.

---

## How it works

```
I₀, I₂  (two real brightness-temperature frames, 180–330 K → [0,1])
   │
   ▼
classical dense optical flow (Farnebäck)      ← not a learned flow network
   │
   ▼
IFNet — RIFE-style coarse-to-fine fusion      (scales 4,2,1 · 64 ch)
   │
   ▼
RefineNet — bounded residual correction (small U-Net)
   │
   ▼
VarianceHead (optional) — per-pixel log-variance, Gaussian NLL
   │
   ▼
Î₁  +  per-pixel σ in kelvin
```

About 1.1 M parameters. Replacing the learned RAFT-lite flow estimator with classical
Farnebäck flow removed ~430 k parameters **and** improved accuracy, which is the project's
main architectural finding. An interactive diagram is in
[docs/architecture/model-architecture.html](docs/architecture/model-architecture.html).

## Results at a glance

Every claim below was **pre-registered** (thresholds and decision rule committed to git
before the data was scored) and evaluated on held-out days/weeks with block-bootstrap
intervals. Positive deltas mean the model is better than the comparator.

| claim | sensor | outcome | evidence |
|---|---|---|---|
| Model beats Farnebäck in kelvin, out-of-sample (H1′) | GOES-19 1-min mesoscale | **Accepted**, MAE +0.075 / +0.076 / +0.079 K, 3 of 3 seeds | [docs/h1prime-result.md](docs/h1prime-result.md) |
| Classical flow beats learned RAFT-lite (H2′) | GOES-19 | **Accepted**, mean +1.05 dB | [docs/h1prime-result.md](docs/h1prime-result.md) |
| Fine-tuned model beats Farnebäck (H1-INSAT) | INSAT-3DR/3DS | **Accepted**, MAE +0.11–0.12 K, 3 of 3 seeds | [docs/insat-multiseed-result.md](docs/insat-multiseed-result.md) |
| Fine-tuning beats zero-shot transfer (H2-INSAT) | INSAT-3DR/3DS | **Accepted**, mean +0.40 dB | [docs/insat-multiseed-result.md](docs/insat-multiseed-result.md) |
| Classical beats RAFT-lite cross-sensor (H2-INSAT-RAFT) | INSAT-3DR/3DS | **Accepted**, mean +0.155 dB | [docs/insat-raft-multiseed-result.md](docs/insat-raft-multiseed-result.md) |
| Margin holds outside convective scenes | INSAT-3DR/3DS | ~+0.36–0.37 dB in every category | [docs/insat-stratified-split-result.md](docs/insat-stratified-split-result.md) |
| Calibrated per-pixel uncertainty | GOES-19 | 0.125 K calibration error, z-spread 1.036 | [docs/calibration-result.md](docs/calibration-result.md) |
| Compact model (−64 % params) non-inferior | GOES-19 | **Accepted** | [docs/ifnet-ablation-result.md](docs/ifnet-ablation-result.md) |
| H1 on the 10-min test split | GOES-19 | **Rejected**, 1 of 3 seeds | [docs/test-result.md](docs/test-result.md) |
| Physics gates G2 / G3 / G4, TV-L1 baseline | GOES-19 | Rejected or incomplete, kept in the record | `docs/g*-result.md`, [docs/tvl1-baseline-result.md](docs/tvl1-baseline-result.md) |

Negative results stay in the record. An internal audit found an evaluation-leakage bug
that inflated an early headline number. That number is retracted in place, not deleted:
see [docs/evaluation-audit.md](docs/evaluation-audit.md).

---

## Install

Requires Python 3.11+.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1          # PowerShell  (bash: source .venv/bin/activate)
pip install -e ".[dev,download]"
```

`download` adds the S3/HTTP clients used to fetch GOES-19 and Himawari-8 from NOAA's
open buckets. `dev` adds pytest, ruff and httpx.

## Data

| source | access | cadence | how to fetch |
|---|---|---|---|
| GOES-19 ABI band 13 | public (NOAA AWS) | 10 min full disk, 1 min mesoscale | `sattsr fetch-goes`, `scripts/fetch_mesoscale.py` |
| Himawari-8/9 AHI band 13 | public (NOAA AWS) | 10 min | `scripts/download_himawari8.py` |
| INSAT-3DR/3DS TIR1 (`3RIMG_L1C_ASIA_MER`) | MOSDAC account required | 30 min | see below |

**INSAT via MOSDAC.** INSAT imagery is downloaded with MOSDAC's own client, `mdapi.py`.
It is third-party, so it isn't vendored here. Download it from the
[MOSDAC download-API page](https://mosdac.gov.in) into the repo root, then:

```powershell
copy config.example.json config.json     # fill in your MOSDAC username and password
python scripts/plan_insat_days.py        # writes experiments/insat_plan.json
python scripts/fetch_insat_phase.py --phase 1
```

`config.json` holds credentials and is gitignored. Never commit it.
`fetch_insat_phase.py` verifies each day as it lands and is resumable.

All raw data, caches, checkpoints and runs (`data/`, `cache/`, `checkpoints/`, `runs/`,
`reports/`) are gitignored. Frozen split manifests and their SHA-256 sidecars live in
`experiments/` and *are* committed.

## Pipeline

```powershell
sattsr prepare  --config configs/goes19.yaml
sattsr train    --config configs/goes19.yaml
sattsr evaluate --config configs/goes19.yaml --checkpoint checkpoints/goes19/best.pt
sattsr finetune --config configs/insat_v4.yaml --checkpoint checkpoints/goes19/best.pt
sattsr infer    --config configs/insat_v4.yaml --checkpoint checkpoints/insat/best.pt `
                --input data/raw/insat --out runs/insat-demo --factor 2
sattsr serve    --runs-dir runs --cache-dir cache --dmw-dir data/dmw/goes19
```

`evaluate` defaults to `--split test`. Every report records the git commit, the
checkpoint SHA-256, split digests and whether the run was truncated, so numbers can be
traced to exact inputs. For long INSAT test splits, use
`scripts/evaluate_insat_chunked.py`, which scores in fresh-process chunks and resumes
after a crash.

### Checking the output

A normal run interpolates every observation it is given, so nothing is left to check
the synthetic frames against. A **holdout run** feeds the model only every factor-th
frame, so the frames it skipped become ground truth at exactly the synthetic timestamps:

```powershell
sattsr infer --config configs/goes19.yaml --checkpoint checkpoints/pretrain/best.pt `
             --input cache/goes19 --from-cache --factor 2 --holdout --out runs/goes19-holdout
sattsr render --run runs/goes19-holdout
```

That writes `validation.nc` (truth and Farnebäck fields) and `validation.json`
(per-frame metrics), leaving `output.nc` as the clean product. The dashboard's Error tab
shows truth, model and Farnebäck side by side with exact per-pixel values.

**Wind validation** asks whether the interpolated frames yield the winds a real
observation would. NOAA publishes derived motion winds for GOES-19 in the same bucket:

```powershell
python scripts/fetch_dmw.py --start 2025-01-05T00:00 --end 2025-01-05T04:00
```

The Motion tab then scores winds tracked across the observed pair, through the model
frame, and through the held-out observation against that operational product.

**Uncertainty.** `configs/train_variance.yaml` trains the same model with a per-pixel
variance head under a Gaussian NLL objective. Inference writes `bt_variance` alongside
the frames, and the Confidence tab reports whether the predicted uncertainty matches
the observed errors.

## Dashboard

`sattsr serve` serves the prebuilt bundle in `web/static/`, so running the dashboard
needs no Node. To change the UI, edit `web/frontend/` (Vite + React + TypeScript) and
rebuild. The build writes straight into `web/static/`:

```powershell
cd web/frontend
npm install
npm test          # vitest
npm run build     # type-check, then bundle into ../static
npm run dev       # hot-reload on :5173, proxying /api to `sattsr serve`
```

The dev proxy targets `http://localhost:8000` by default. Set `SATTSR_API_URL` to point
it elsewhere. Commit the rebuilt `web/static/` together with the source change, because
`tests/web` fails on a stale bundle.

## Tests

```powershell
pytest            # full suite
pytest -m slow    # longer-running integration tests
ruff check .
```

CI runs the suite on every push to `main` and on every pull request.

## Repository layout

```
src/sattsr/        package: io readers, geo grid, data/datasets, models, losses,
                   train, eval, infer, viz, cli
web/               FastAPI backend, React frontend source (frontend/), built bundle (static/)
configs/           YAML experiment configs (goes19, himawari, insat_v4, ablations, ...)
scripts/           data fetchers, split freezers, sweeps, analysis runners
experiments/       frozen split manifests + SHA-256 sidecars, structured run logs
docs/              pre-registrations, results, audit, architecture, project report
research_notes/    literature survey notes behind the approach selection
tests/             pytest suite mirroring src/
```

## Documentation

- **Project report:** [docs/report/SatTSR_Project_Report.pdf](docs/report/SatTSR_Project_Report.pdf)
- **Evaluation audit (start here if you're checking the numbers):** [docs/evaluation-audit.md](docs/evaluation-audit.md)
- **Pre-registrations:** `docs/*-preregistration.md`. Each one is committed before its matching `*-result.md`.
- **INSAT cross-sensor series:** `docs/insat-*.md`
