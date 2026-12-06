# sattsr — Cross-Sensor Temporal Super Resolution for Geostationary Thermal Imagery

Raises the effective cadence of geostationary thermal-IR imagery from 30 min to 15 min
and 7.5 min using a learned optical-flow frame-interpolation model, and applies it to
INSAT-3DR/3DS.

## Install

    py -3.13 -m venv .venv
    .\.venv\Scripts\Activate.ps1     # PowerShell
    pip install -e ".[dev,download]"

## Pipeline

    sattsr prepare  --config configs/goes19.yaml
    sattsr train    --config configs/goes19.yaml
    sattsr evaluate --config configs/goes19.yaml --checkpoint checkpoints/goes19/best.pt
    sattsr finetune --config configs/insat.yaml  --checkpoint checkpoints/goes19/best.pt
    sattsr infer    --config configs/insat.yaml  --checkpoint checkpoints/insat/best.pt \
                    --input data/raw/insat --out runs/insat-demo --factor 2
    sattsr serve    --runs-dir runs --cache-dir cache --dmw-dir data/dmw/goes19

Synthetic frames are always flagged `synthetic=1` in the output NetCDF. They are
decision-support augmentation, never a substitute for real observations.

## Checking the output

A normal run interpolates every observation it is given, so nothing is left to
check the synthetic frames against. A **holdout run** feeds the model only every
factor-th frame, which makes the frames it skipped ground truth at exactly the
synthetic timestamps -- the problem statement's "00:00 and 00:20 in, 00:10 out":

    sattsr infer --config configs/goes19.yaml \
                 --checkpoint checkpoints/pretrain/best.pt \
                 --input cache/goes19 --from-cache --factor 2 --holdout \
                 --out runs/goes19-holdout
    sattsr render --run runs/goes19-holdout

That writes `validation.nc` (truth and Farneback fields) and `validation.json`
(per-frame metrics), leaving `output.nc` as the clean product. The dashboard's
Error tab then shows truth, model and Farneback side by side with exact
per-pixel values.

**Wind validation** asks the question image metrics cannot: do the interpolated
frames yield the winds a real observation would? NOAA publishes its own derived
motion winds for GOES-19 in the same open bucket as the imagery:

    python scripts/fetch_dmw.py --start 2025-01-05T00:00 --end 2025-01-05T04:00

The Motion tab then scores winds tracked three ways -- across the observed pair,
using the model frame, and using the held-out observation -- against that
operational product.

**Uncertainty.** `configs/train_variance.yaml` trains the same model with a
per-pixel variance head under a Gaussian NLL objective. Inference writes
`bt_variance` alongside the frames, and the Confidence tab reports whether that
predicted uncertainty actually matches the errors observed.

## Dashboard frontend

`sattsr serve` serves the prebuilt bundle in `web/static/`, so running the dashboard
needs no Node. To change the UI, edit `web/frontend/` (Vite + React + TypeScript)
and rebuild; the build writes straight into `web/static/`:

    cd web/frontend
    npm install
    npm test          # vitest
    npm run build     # type-check, then bundle into ../static
    npm run dev       # hot-reload on :5173, proxying /api to `sattsr serve` on :8000

Commit the rebuilt `web/static/` with the source change; `tests/web` fails on a
stale bundle.
