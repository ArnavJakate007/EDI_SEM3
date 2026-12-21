# Contributing to SatTSR

## Local development setup

```bash
# 1. Clone
git clone https://github.com/ArnavJakate007/sattsr-thermal-interpolation.git
cd sattsr-thermal-interpolation

# 2. Create virtualenv (Python 3.11+)
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# 3. Install in editable mode with dev extras
pip install -e ".[dev]"

# 4. Configure env (INSAT download only; skip if using GOES-19)
cp .env.example .env
# edit .env with your MOSDAC credentials if needed

# 5. Run the test suite
pytest tests/ -q -m "not slow"

# 6. Run the linter
ruff check src/ scripts/
ruff format src/ scripts/
```

## Frontend setup (optional)

```bash
cd web/frontend
npm ci
npm run dev      # dev server on :5173, proxies /api to :8000
npm run build    # production build → web/static/ (commit the result)
```

> **Note:** `web/static/` is the committed pre-built frontend served by FastAPI.
> After any source change under `web/frontend/src/`, re-run `npm run build` from
> `web/frontend/` and commit the updated `web/static/` directory.
> CI will fail if `web/static/` is out of sync with the source.

## Branch naming

| Type | Pattern | Example |
|------|---------|---------|
| Feature | `feat/<short-name>` | `feat/model-improvements` |
| Bug fix | `fix/<short-name>` | `fix/split-index-bug` |
| Docs | `docs/<short-name>` | `docs/update-readme` |

## Pull request checklist

- [ ] `pytest tests/ -q -m "not slow"` passes locally
- [ ] `ruff check src/ scripts/` passes (no new errors)
- [ ] New features have a corresponding test
- [ ] Pre-registration docs committed **before** scoring test data
- [ ] Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, etc.)

## Pre-registration discipline

This project uses pre-registration for all hypothesis tests: the hypothesis,
acceptance threshold, and analysis script must be committed **before** any test
data is scored.  See `docs/h1-1min-preregistration.md` for an example.

## Code style

- Python: formatted with `ruff format`, linted with `ruff check`
- TypeScript: formatted with Prettier (`npm run format` in `web/frontend/`)
- Line length: 100 characters

## Questions?

Open a GitHub Issue using the bug report template.
