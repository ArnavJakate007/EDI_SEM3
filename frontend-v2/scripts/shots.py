"""Headless screenshots of the built app. Run `npm run build && npm run preview` first.

All shots force ?source=demo so they are deterministic and never depend on a backend.
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/") + "?source=demo"
OUT = Path(os.environ.get("SHOTS_OUT") or Path(__file__).resolve().parents[1] / "screenshots")
OUT.mkdir(parents=True, exist_ok=True)

# name, query, hover (fraction of the stage), extra
SHOTS = [
    ("observe-synthetic", "&run=demo-holdout&f=5", (0.46, 0.5)),
    ("observe-observed", "&run=demo-holdout&f=4", None),
    ("compare-swipe", "&run=demo-holdout&f=5&mode=compare", (0.35, 0.5)),
    ("compare-side", "&run=demo-holdout&f=5&mode=compare&insp=1", None),  # side-by-side is chosen in the inspector, below
    ("error-abs", "&run=demo-holdout&f=5&mode=error", (0.46, 0.5)),
    ("blocked-sigma", "&run=demo-holdout&f=5&mode=sigma", None),
    ("blocked-compare-noholdout", "&run=demo-observation-only&f=5&mode=compare", None),
    ("export", "&run=demo-holdout&f=5&mode=export", None),
    ("fill", "&run=demo-holdout&f=5&fit=fill", None),
    ("details-open", "&run=demo-holdout&f=5&insp=1", None),
]
SIZES = {"1440x900": (1440, 900), "1280x800": (1280, 800), "820x1180": (820, 1180), "390x844": (390, 844)}

if __name__ == "__main__":
    only = sys.argv[1:]
    sizes = {k: v for k, v in SIZES.items() if not only or k in only}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        for label, (w, h) in sizes.items():
            for name, query, hover in SHOTS:
                pg = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 800 else 1)
                errs = []
                pg.on("console", lambda m, e=errs: e.append(m.text) if m.type == "error" else None)
                pg.on("pageerror", lambda x, e=errs: e.append(str(x)))
                pg.goto(BASE + query)
                pg.wait_for_selector("[data-testid=viewport]")
                pg.wait_for_timeout(900)
                if name == "compare-side":
                    # The app has no URL parameter for the layout, so it has to be selected like a user would.
                    pg.get_by_role("button", name="Side by side").click()
                    if w < 1100:
                        pg.get_by_role("button", name="Close inspector").click()
                    pg.wait_for_timeout(600)
                    assert pg.locator("[data-testid=viewport]").get_attribute("data-arrangement") == "side", f"{label}: not side by side"
                    chips = pg.locator("[data-testid=chip]")
                    assert chips.count() == 2 and all(chips.nth(k).is_visible() for k in range(2)), f"{label}: both pane labels must be visible"
                if hover:
                    box = pg.locator("[data-testid=viewport]").bounding_box()
                    pg.mouse.move(box["x"] + box["width"] * hover[0], box["y"] + box["height"] * hover[1])
                    pg.wait_for_timeout(250)
                pg.screenshot(path=str(OUT / f"{label}_{name}.png"))
                print(label, name, "errors:", errs or "none")
                pg.close()
        b.close()
