"""Production-build performance probe: what each view downloads and how long until it is usable.

    python3 scripts/perf_probe.py

Needs `npm run build` and `vite preview --port 5190 --host 127.0.0.1`. Numbers come from headless Chrome on the machine
running it, with no network throttling and software WebGL, so treat times as relative, not as user-experienced figures.
Transfer sizes are the bytes the preview server sends (uncompressed); a real host should gzip/brotli (JS/CSS shrink ~3x).
"""
import os
import sys
from collections import defaultdict
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
GL = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
VIEWS = [
    ("Console (demo)", "?source=demo&run=demo-holdout&f=5", "[data-testid=viewport]"),
    ("Research overview (demo)", "?source=demo&view=research&run=demo-season&s=overview", "[data-testid=research] .rs-sec"),
    ("Landing, WebGL", "?source=demo&view=home", "[data-testid=hero-scene][data-scene=ready]"),
    ("Landing, fallback (?webgl=off)", "?source=demo&view=home&webgl=off", "[data-testid=hero-scene][data-scene=fallback]"),
]
KIND = {"script": "js", "stylesheet": "css", "font": "font", "image": "image", "fetch": "api", "xhr": "api"}


def kb(n):
    return f"{n / 1024:7.0f} kB"


def main():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=GL)
        print(f"{'view':34s} {'reqs':>5s} {'total':>10s} {'js':>10s} {'css':>9s} {'fonts':>13s} {'images':>10s} {'ready':>8s} {'LCP':>7s} {'fail':>5s} {'errors':>6s}")
        for name, q, ready in VIEWS:
            ctx = b.new_context(viewport={"width": 1440, "height": 900})
            pg = ctx.new_page()
            sizes, counts, fails, errs = defaultdict(int), defaultdict(int), [], []
            def on_resp(r):
                try:
                    body = r.body()
                except Exception:
                    body = b""
                k = KIND.get(r.request.resource_type, "other")
                sizes[k] += len(body); counts[k] += 1
                if r.status >= 400:
                    fails.append(f"{r.status} {r.url}")
            pg.on("response", on_resp)
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda x: errs.append(str(x)))
            pg.add_init_script("window.__lcp = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });")
            pg.goto(BASE + q, wait_until="commit")
            t0 = pg.evaluate("performance.now()")
            pg.wait_for_selector(ready, timeout=60000)
            t_ready = pg.evaluate("performance.now()")
            pg.wait_for_timeout(2500)
            lcp = pg.evaluate("window.__lcp")
            tot = sum(sizes.values()); nreq = sum(counts.values())
            print(f"{name:34s} {nreq:5d} {kb(tot)} {kb(sizes['js'])} {kb(sizes['css'])[2:]} {counts['font']:3d}/{kb(sizes['font'])[2:]} {kb(sizes['image'])} {t_ready / 1000:7.2f}s {lcp / 1000:6.2f}s {len(fails):5d} {len(errs):6d}")
            for f in fails:
                print("      FAILED:", f)
            for e in errs[:3]:
                print("      ERROR:", e[:140])
            if name == "Landing, WebGL":
                f0 = int(pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || 0")); pg.wait_for_timeout(4000)
                f1 = int(pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || 0"))
                print(f"      3D frame rate on the software renderer: {(f1 - f0) / 4:.1f} fps (a real GPU is expected to be much higher; unmeasured)")
            ctx.close()
        b.close()


if __name__ == "__main__":
    main()
