"""Headless screenshots of the landing page. Run `npm run build && npm run preview` first.

    python3 scripts/landing_shots.py [1440x900 1280x800 820x1180 390x844]
    ONLY=hero,evidence python3 scripts/landing_shots.py 1440x900     # limit views
    POSTER=1 python3 scripts/landing_shots.py                        # (re)write the static hero posters

The page scrolls inside its own container, so views are reached by scrolling that container. Scroll-scrubbed
sections (the observation gap) are shot at a chosen progress. WebGL runs on the software rasteriser in headless
Chrome, which is slower than a GPU but renders the same scene.
"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
URL = BASE + "?view=home&source=demo"
ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.environ.get("SHOTS_OUT") or ROOT / "screenshots" / "landing")
OUT.mkdir(parents=True, exist_ok=True)
SIZES = {"1440x900": (1440, 900), "1920x1080": (1920, 1080), "1280x800": (1280, 800), "820x1180": (820, 1180), "768x1024": (768, 1024), "390x844": (390, 844)}
ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"]

# name, how to reach it
VIEWS = ["hero", "gap-open", "gap-filled", "method", "capabilities", "evidence", "evidence-plot", "outcomes", "finale"]


def goto_view(pg, name):
    js = """
    (name) => {
      const r = document.querySelector('.landing'); const vh = r.clientHeight;
      const top = (sel) => { const e = document.querySelector(sel); return e.getBoundingClientRect().top - r.getBoundingClientRect().top + r.scrollTop; };
      const at = (y) => { r.style.scrollBehavior = 'auto'; r.scrollTo(0, y); };
      if (name === 'hero') at(0);
      else if (name === 'gap-open' || name === 'gap-filled') { const g = document.querySelector('#gap'); const h = g.getBoundingClientRect().height - vh; at(top('#gap') + h * (name === 'gap-open' ? 0.38 : 0.95)); }
      else if (name === 'method') at(top('#method') + 40);
      else if (name === 'capabilities') at(top('#capabilities') - 20);
      else if (name === 'evidence') at(top('#evidence') + 30);
      else if (name === 'evidence-plot') at(top('.ev-fig') - 90);
      else if (name === 'outcomes') at(top('.outcomes') - 90);
      else if (name === 'finale') at(r.scrollHeight);
    }"""
    pg.evaluate(js, name)
    pg.wait_for_timeout(1700 if name in ("finale", "hero") else 1300)


def full_strip(pg, w, h):
    """The whole page as one tall image: the page scrolls inside a container with a fixed 3D layer behind,
    so it is captured in consecutive screens and stacked. Fixed items (nav, 3D layer) therefore repeat per screen."""
    from io import BytesIO
    from PIL import Image
    total = pg.evaluate("document.querySelector('.landing').scrollHeight")
    shots, y = [], 0
    while True:
        pg.evaluate("(y) => { const r = document.querySelector('.landing'); r.style.scrollBehavior = 'auto'; r.scrollTo(0, y); }", y)
        pg.wait_for_timeout(750)
        shots.append(Image.open(BytesIO(pg.screenshot())).convert("RGB"))
        if y + h >= total:
            break
        y += h - 60   # 60 px overlap so no content is cut between screens
    sw, sh = shots[0].size
    strip = Image.new("RGB", (sw, sh * len(shots)))
    for i, im in enumerate(shots):
        strip.paste(im, (0, i * sh))
    strip.resize((sw // 2, strip.height // 2), Image.LANCZOS).save(OUT / "390x844_full-page.png", optimize=True)
    cols = 6
    rows = (len(shots) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * (sw // 3 + 8), rows * (sh // 3 + 8)), (20, 24, 30))
    for i, im in enumerate(shots):
        sheet.paste(im.resize((sw // 3, sh // 3), Image.LANCZOS), ((i % cols) * (sw // 3 + 8), (i // cols) * (sh // 3 + 8)))
    sheet.save(OUT / "390x844_contact-sheet.png", optimize=True)
    print("  full page:", len(shots), "screens ->", strip.size)


def open_page(b, w, h):
    ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 800 else 1)
    pg = ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda x: errs.append(str(x)))
    pg.goto(URL)
    pg.wait_for_selector("[data-testid=landing]")
    pg.wait_for_function("document.querySelector('[data-testid=hero-scene]').dataset.scene !== 'loading'", timeout=60000)
    try:  # the procedural clouds are painted a few ms per frame, so slow machines take a while
        pg.wait_for_function("document.querySelector('[data-testid=hero-canvas]').dataset.clouds === 'ready'", timeout=120000)
    except Exception:
        pass
    pg.wait_for_timeout(3500)  # intro easing and the cloud fade-in
    return pg, errs


if __name__ == "__main__":
    only_sizes = [a for a in sys.argv[1:] if a in SIZES]
    sizes = {k: v for k, v in SIZES.items() if not only_sizes or k in only_sizes}
    only = os.environ.get("ONLY", "").split(",") if os.environ.get("ONLY") else None
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=ARGS)
        for label, (w, h) in sizes.items():
            pg, errs = open_page(b, w, h)
            print(label, "scene:", pg.evaluate("document.querySelector('[data-testid=hero-scene]').dataset.scene"))
            for v in VIEWS:
                if only and v not in only:
                    continue
                goto_view(pg, v)
                pg.screenshot(path=str(OUT / f"{label}_{v}.png"))
                print(" ", label, v)
            if os.environ.get("POSTER") == "1" and label in ("1440x900", "390x844"):
                goto_view(pg, "hero")
                pg.add_style_tag(content=".lnav,.l-hero-copy,.hud,.cue,.skip{visibility:hidden!important}.stage3d::after,.l-hero::after{display:none!important}")
                pg.wait_for_timeout(300)
                dest = ROOT / "public" / "earth" / ("hero-poster-wide.jpg" if label == "1440x900" else "hero-poster-tall.jpg")
                pg.screenshot(path=str(dest), type="jpeg", quality=82)
                print("  poster ->", dest)
            if label == "390x844" and not only:
                full_strip(pg, w, h)
            print(" ", label, "console errors:", errs or "none")
            pg.context.close()
        b.close()
