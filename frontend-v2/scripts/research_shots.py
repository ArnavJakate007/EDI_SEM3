"""Headless screenshots of the Research view. Run `npm run build && npm run preview` first.

    python3 scripts/research_shots.py [1440x900 1280x800 820x1180 390x844]     # ONLY=metrics,compare to limit sections

Always ?source=demo so the shots are deterministic. Full-page captures of each section's scroll
area (the page itself does not scroll; the section pane does), so the whole section is reviewed.
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/") + "?source=demo&view=research"
OUT = Path(os.environ.get("SHOTS_OUT") or Path(__file__).resolve().parents[1] / "screenshots" / "research")
OUT.mkdir(parents=True, exist_ok=True)
SIZES = {"1440x900": (1440, 900), "1280x800": (1280, 800), "820x1180": (820, 1180), "390x844": (390, 844)}
SHOTS = [
    ("overview", "&run=demo-season&s=overview"),
    ("metrics", "&run=demo-season&s=metrics"),
    ("compare", "&run=demo-season&s=compare"),
    ("calibration", "&run=demo-season&s=calibration"),
    ("errors", "&run=demo-season&s=errors"),
    ("motion", "&run=demo-season&s=motion"),
    ("monitor", "&run=demo-season&s=monitor"),
    ("reports", "&run=demo-season&s=reports"),
    ("calibration-unavailable", "&run=demo-holdout&s=calibration"),
    ("metrics-unavailable", "&run=demo-observation-only&s=metrics"),
]

if __name__ == "__main__":
    only = sys.argv[1:]
    sizes = {k: v for k, v in SIZES.items() if not only or k in only}
    full = os.environ.get("FULL", "1") == "1"
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        for label, (w, h) in sizes.items():
            for name, query in SHOTS:
                if os.environ.get("ONLY") and name not in os.environ["ONLY"].split(","):
                    continue
                pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 800 else 1)
                errs = []
                pg.on("console", lambda m, e=errs: e.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda x, e=errs: e.append(str(x)))
                pg.goto(BASE + query)
                pg.wait_for_selector("[data-testid=research] .rs-sec")
                pg.wait_for_timeout(2600)  # demo validation is computed in the browser; let charts settle
                if full:
                    # Grow the viewport to the section's height so one capture holds the whole section.
                    sh = pg.evaluate("document.querySelector('.rs-main').scrollHeight + document.querySelector('.rs-main').getBoundingClientRect().top")
                    pg.set_viewport_size({"width": w, "height": max(h, int(sh) + 4)})
                    pg.wait_for_timeout(500)
                pg.screenshot(path=str(OUT / f"{label}_{name}.png"))
                print(label, name, "errors:", errs or "none")
                pg.close()
        b.close()
