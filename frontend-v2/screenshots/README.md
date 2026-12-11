# Screenshots

Demo shots use the labelled demo scene; "mock" shots use invented flat-grey frames from `scripts/mock_backend.py`.
**None of these show a real SatTSR run or a real backend.**

**Not in version control:** the large `redesign-console/`, `redesign-landing/` and `redesign-research/` folders (the
`redesign-*` rows below) are intentionally kept only on the machine that made them, to keep the repository small. In a
fresh clone those folders are absent; the scripts named below recreate the current ("after") images.

| Folder | What it is | Captured from |
|---|---|---|
| `*.png` (this folder) | **Historical** Console set from the original build, kept for reference. It predates the visual redesign and the later fixes, and its 1280×800 views show timeline buttons covered by the speed control (since fixed). The exception is `*_compare-side.png`, re-captured on 2026-12-10. | original build; compare-side: current |
| `historical/` | Four files that were saved as `compare-side.png` but actually show the **swipe** layout. Kept, renamed. | original build and pre-3B-0 build |
| `redesign-console/before/`, `after/` | Phase 3B-0 defect fixes. The `compare-side` files in `before/` were re-captured on 2026-12-10 from a rebuild of the pre-3B-0 code. | pre-3B-0 / 3B-0 |
| `redesign-console/foundation/before/`, `after/` | Phase 3B-1 visual foundation: every mode and state at six sizes, demo and mock (`scripts/console_foundation_shots.py`). | 3B-0 build / 3B-1 |
| `redesign-console/inspector/before/`, `after/` | Phase 3B-3: inspector, metrics, export panel and the exported PNGs themselves (`png-*`), labelled demo (`scripts/console_inspector_shots.py`). |
| `redesign-console/workspace/before/`, `after/` | Phase 3B-2 workspace: stage, timeline, comparison layouts, collapsed inspector, 49-frame run (`scripts/console_workspace_shots.py`). States that did not exist before have no `before` image. | 3B-1 build / 3B-2 |
| `redesign-research/before/`, `after/` | Phase 4: all eight Research sections and the two unavailable states, demo (`scripts/research_shots.py`). | 3B-3 build / Phase 4 |
| `final/` | **The current build**, from the final QA pass: Landing, the Console's Observe, Compare, Error and Uncertainty views and all eight Research sections, each at 1440×900 and 390×844 (first screen only; phone Console without the details sheet), plus the two export panels (`*-mock`, mock backend). | final QA, 2026-12-11 |
| `reliability/` | Timeout, backend-down and partly failed comparison states (mock). | before the redesign |
| `redesign-landing/`, `landing/`, `research/` | Landing page sets and the **historical** dark Research set. | as of their phase |
| `qa/` | Before/after evidence for the Phase 5 CSS fixes. | Phase 5 |
