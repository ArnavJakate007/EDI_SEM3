"""Browser checks for the landing page (no backend needed). Needs `npm run build` and
`vite preview --port 5190 --host 127.0.0.1`.

    python3 scripts/landing_checks.py

WebGL runs on the software rasteriser in headless Chrome. Pillow is used to prove the canvas is painted.
"""
import io
import os
import re
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
L = BASE + "?view=home&source=demo"
GL = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"]
NOGL = ["--no-sandbox", "--disable-gpu", "--disable-3d-apis", "--disable-webgl", "--disable-webgl2"]
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def page(b, url, w=1440, h=900, reduced=False):
    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference")
    pg = ctx.new_page()
    errs: list[str] = []
    reqs: list[str] = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda x: errs.append(str(x)))
    pg.on("response", lambda r: errs.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    pg.on("request", lambda r: reqs.append(r.url))
    pg.goto(url)
    pg._errs, pg._reqs = errs, reqs  # type: ignore[attr-defined]
    return pg


def ready(pg, timeout=60000):
    pg.wait_for_selector("[data-testid=landing]")
    pg.wait_for_function("document.querySelector('[data-testid=hero-scene]').dataset.scene !== 'loading'", timeout=timeout)


def scene(pg):
    return pg.evaluate("document.querySelector('[data-testid=hero-scene]').dataset.scene")


def scroll_to(pg, y):
    pg.evaluate("(y) => { const r = document.querySelector('.landing'); r.style.scrollBehavior = 'auto'; r.scrollTo(0, y); }", y)
    pg.wait_for_timeout(500)


def section_top(pg, sel):
    return pg.evaluate("(s) => { const r = document.querySelector('.landing'); return document.querySelector(s).getBoundingClientRect().top - r.getBoundingClientRect().top + r.scrollTop; }", sel)


def run(b, b_nogl):
    # ── structure, headline, 3D ──
    pg = page(b, L); ready(pg); pg.wait_for_timeout(3500)
    check("page title names the product and the idea", "Temporal super-resolution" in pg.title(), pg.title())
    check("hero headline is specific, not generic marketing", "Between two scans, the clouds keep moving." in pg.inner_text("[data-testid=hero] h1"))
    check("all six parts of the page are present", all(pg.locator(f"[data-testid={t}]").count() == 1 for t in ["hero", "gap", "method", "capabilities", "evidence", "finale"]))
    check("3D scene loaded (WebGL ready)", scene(pg) == "ready", scene(pg))
    png = pg.locator("[data-testid=hero-canvas]").screenshot()
    from PIL import Image, ImageStat
    im = Image.open(io.BytesIO(png)).convert("L")
    sd = ImageStat.Stat(im).stddev[0]
    check("the canvas is actually painted (not blank)", sd > 12, f"pixel stddev {sd:.1f}")
    f0 = int(pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || 0")); pg.wait_for_timeout(1800)
    f1 = int(pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || 0"))
    check("the scene animates while visible", f1 > f0, f"{f0} -> {f1} frames")
    check("canvas is described for assistive tech", "geostationary" in (pg.get_attribute("[data-testid=hero-canvas]", "aria-label") or ""))
    check("three.js is a separate chunk fetched for the landing page", any(re.search(r"/earth-[\w-]+\.js", u) for u in pg._reqs))
    check("the surface texture is requested at full size on desktop", any("blue-marble-2048.jpg" in u for u in pg._reqs))
    # pauses when scrolled away
    scroll_to(pg, section_top(pg, "#method")); pg.wait_for_timeout(800)
    a = int(pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || 0")); pg.wait_for_timeout(1500)
    c = int(pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || 0"))
    check("rendering pauses once the 3D layer has faded out", c == a, f"{a} -> {c}")
    scroll_to(pg, 0)
    check("no console errors on a visit to the top", not pg._errs, "; ".join(pg._errs)[:200])
    pg.close()

    # ── the observation gap tells its story by scroll ──
    pg = page(b, L); ready(pg); pg.wait_for_timeout(2500)
    top = section_top(pg, "#gap")
    h = pg.evaluate("document.querySelector('#gap').getBoundingClientRect().height - document.querySelector('.landing').clientHeight")
    phases, recon = [], []
    for p in (0.05, 0.36, 0.62, 0.97):
        scroll_to(pg, top + h * p); pg.wait_for_timeout(900)
        phases.append(pg.get_attribute("#gap", "data-phase"))
        recon.append(float(pg.evaluate("getComputedStyle(document.querySelector('#gap .recon')).opacity")))
    check("scrolling through the gap advances its four phases in order", phases == ["0", "1", "2", "3"], str(phases))
    check("the reconstructed frame only appears at the end, after both observations", recon[0] < 0.05 and recon[2] < 0.05 and recon[3] > 0.9, str([round(x, 2) for x in recon]))
    cap = pg.inner_text("#gap .cap[data-i='3']")
    check("final caption says the frame is synthetic and not an observation", "synthetic" in cap and "never passed off" in cap)
    check("timeline shows real cadences from the project", all(x in pg.inner_text("#gap .cad") for x in ["1 min", "10 min", "30 min", "GOES-19", "INSAT"]))
    check("timeline imagery is labelled as demo, with the middle frame called a stand-in", "stand-in" in pg.inner_text("#gap .demo-note"))
    pg.close()

    # ── method ──
    pg = page(b, L); ready(pg); pg.wait_for_timeout(2500)
    steps = pg.locator("[data-testid=step]")
    t = pg.inner_text("[data-testid=method]")
    check("method has five ordered steps", steps.count() == 5)
    check("method uses only documented terms (Farnebäck, IFNet, RefineNet, VarianceHead, synthetic = 1)", all(x in t for x in ["Farnebäck", "IFNet", "RefineNet", "VarianceHead", "synthetic = 1"]))
    check("method says its images are illustrations, not model internals", "Not the network's internal activations" in t and "Demo imagery" in t.replace("DEMO IMAGERY", "Demo imagery"))
    pg.close()

    # ── capabilities honesty ──
    pg = page(b, L); ready(pg); pg.wait_for_timeout(2000)
    caps = pg.locator("[data-testid=capability]")
    check("capabilities: all seven are listed", caps.count() == 7)
    check("capabilities: each one states what it needs", all(len(caps.nth(i).locator(".need").inner_text()) > 3 for i in range(caps.count())))
    check("capabilities: uncertainty needs a variance head", "variance head" in caps.nth(4).inner_text().lower())
    check("capabilities: motion is called image motion, not wind", "not a validated wind" in caps.nth(5).inner_text())
    pg.close()

    # ── evidence: honesty ──
    pg = page(b, L); ready(pg); pg.wait_for_timeout(2000)
    ev = pg.inner_text("[data-testid=evidence]")
    check("evidence: the rejected result is shown", "Rejected, 1 of 3 seeds" in ev)
    check("evidence plot has 9 seeds, 7 clear of zero and 2 not (hollow)", pg.locator("[data-testid=forest] .f-row").count() == 9 and pg.locator("[data-testid=forest] .f-row .f-pt-ok").count() == 7 and pg.locator("[data-testid=forest] .f-row .f-pt-no").count() == 2)
    check("evidence: weak calibration result is flagged as not pre-registered", "not pre-registered" in ev and "no outcome for it is on record" in ev)
    check("evidence: caveats name the thin sampling and separate demo data", "indicative" in pg.inner_text("[data-testid=caveats]") and "demo data" in pg.inner_text("[data-testid=caveats]").lower())
    check("evidence cites source files", all(x in pg.text_content("[data-testid=evidence]") for x in ["docs/h1prime-result.md", "docs/insat-multiseed-result.md", "docs/test-result.md"]))
    page_text = pg.inner_text("[data-testid=landing]")
    check("no invented percentage claims anywhere on the page", not re.search(r"\d\s?%", page_text), ", ".join(re.findall(r".{12}\d\s?%.{6}", page_text))[:120])
    check("no superiority or 'state of the art' claims", not re.search(r"state[- ]of[- ]the[- ]art|outperform|best[- ]in|revolution|breakthrough", page_text, re.I))
    check("credits name NASA Blue Marble and say the clouds are procedural", "Blue Marble" in page_text and "procedural" in page_text)
    pg.close()

    # ── navigation, run context, history ──
    pg = page(b, L + "&run=demo-season"); ready(pg); pg.wait_for_timeout(1500)
    pg.get_by_role("link", name="Evidence", exact=True).click()
    try:  # smooth scroll; the 3D layer can make individual frames slow, so wait for it to settle rather than for a fixed time
        pg.wait_for_function("Math.abs(document.querySelector('#evidence').getBoundingClientRect().top) < 140", timeout=10000)
    except Exception:
        pass
    d = pg.evaluate("Math.abs(document.querySelector('#evidence').getBoundingClientRect().top)")
    check("anchor link scrolls to its section", d < 140, f"{d:.0f}px from top")
    pg.locator("[data-testid=brand]").click()
    try:
        pg.wait_for_function("document.querySelector('.landing').scrollTop < 5", timeout=9000)
    except Exception:
        pass
    check("wordmark on the landing page returns to the top", pg.evaluate("document.querySelector('.landing').scrollTop") < 5)
    check("wordmark stays on the landing page (no navigation)", "view=home" in pg.url)
    pg.locator("[data-testid=hero-console]").click(); pg.wait_for_selector("[data-testid=viewport]")
    check("Open Console reaches the Console", pg.locator("[data-testid=viewport]").count() == 1)
    check("Open Console keeps the selected run", "run=demo-season" in pg.url, pg.url)
    pg.go_back(); ready(pg)
    check("Back returns to the landing page", pg.locator("[data-testid=landing]").count() == 1)
    pg.locator("[data-testid=hero-research]").click(); pg.wait_for_selector("[data-testid=research] .rs-sec")
    check("Explore research reaches the Research dashboard with the run kept", "view=research" in pg.url and "run=demo-season" in pg.url and pg.locator("[data-testid=run-select]").input_value() == "demo-season", pg.url)
    pg.go_back(); ready(pg)
    pg.go_forward(); pg.wait_for_selector("[data-testid=research] .rs-sec")
    check("Forward returns to Research", pg.locator("[data-testid=research]").count() == 1)
    pg.click(".pnav .brand"); ready(pg)
    check("the wordmark in Research opens the landing page", pg.locator("[data-testid=landing]").count() == 1)
    pg.click("[data-testid=nav-console]"); pg.wait_for_selector("[data-testid=viewport]")
    pg.click(".pnav .brand"); ready(pg)
    check("the wordmark in the Console opens the landing page", pg.locator("[data-testid=landing]").count() == 1)
    pg.close()

    # final CTAs
    pg = page(b, L + "&run=demo-holdout"); ready(pg); pg.wait_for_timeout(1500)
    scroll_to(pg, pg.evaluate("document.querySelector('.landing').scrollHeight")); pg.wait_for_timeout(1500)
    check("final CTA offers Open Console and Explore research", pg.locator("[data-testid=cta-console]").is_visible() and pg.locator("[data-testid=cta-research]").is_visible())
    pg.locator("[data-testid=cta-research]").click(); pg.wait_for_selector("[data-testid=research] .rs-sec")
    check("final CTA 'Explore research' works and keeps the run", "run=demo-holdout" in pg.url, pg.url)
    pg.close()

    # Landing CSS is lazy but stays loaded after a single-page navigation: it must not restyle the other views.
    def layout(pg):
        return pg.evaluate("""() => { const r = document.querySelector('nav.rail'), a = document.querySelector('.track .axis');
          const R = r.getBoundingClientRect(), A = a.getBoundingClientRect(); return [Math.round(R.width), Math.round(R.height), Math.round(A.height)]; }""")
    pg = page(b, BASE + "?source=demo&run=demo-holdout&f=5"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(1200)
    fresh = layout(pg)
    pg.click(".pnav .brand"); ready(pg); pg.wait_for_timeout(800)
    pg.locator("[data-testid=hero-console]").click(); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(1200)
    check("Console layout is identical after visiting the landing page (no CSS leak)", layout(pg) == fresh, f"fresh {fresh}, after {layout(pg)}")
    pg.click("[data-testid=nav-research]"); pg.wait_for_selector("[data-testid=research] .rs-sec"); pg.wait_for_timeout(1500)
    hh = pg.evaluate("document.querySelector('.rs .hero').getBoundingClientRect().height")
    check("Research overview hero is not restyled by the landing page", hh < 700, f"{hh:.0f}px")
    pg.get_by_role("button", name="Reports").click() if False else pg.click("[data-testid=section-reports]"); pg.wait_for_timeout(1200)
    mx = pg.evaluate("(() => { const e = document.querySelector('.rs-sec'); return e ? getComputedStyle(e).maxWidth : '' })()")
    check("Research sections keep their own width after a landing visit", mx == "1180px", mx)
    pg.close()

    # keyboard
    pg = page(b, L); ready(pg); pg.wait_for_timeout(1200)
    pg.keyboard.press("Tab")
    check("first Tab stop is the skip link", pg.evaluate("document.activeElement.className") == "skip")
    pg.keyboard.press("Enter"); pg.wait_for_timeout(200)
    check("the skip link moves focus to the main content", pg.evaluate("document.activeElement.id") == "top")
    pg.close()

    # ── fallback ──
    pg = page(b, L + "&webgl=off"); ready(pg); pg.wait_for_timeout(800)
    check("?webgl=off shows the static poster, not a broken canvas", scene(pg) == "fallback" and pg.evaluate("document.querySelector('.stage3d .poster img').naturalWidth") > 100)
    check("fallback: the hero text and both CTAs still work", pg.locator("[data-testid=hero-console]").is_visible() and pg.locator("[data-testid=hero-research]").is_visible())
    check("fallback: no console errors", not pg._errs, "; ".join(pg._errs)[:200])
    check("fallback: three.js is never downloaded", not any(re.search(r"/earth-[\w-]+\.js", u) for u in pg._reqs))
    scroll_to(pg, 900); pg.wait_for_timeout(500)
    check("fallback: the poster fades with scroll like the scene would", float(pg.evaluate("getComputedStyle(document.querySelector('[data-testid=hero-scene]')).opacity")) < 0.6)
    pg.close()
    pg = page(b_nogl, L); ready(pg); pg.wait_for_timeout(800)
    check("a browser without WebGL falls back gracefully", scene(pg) == "fallback" and pg.get_attribute("[data-testid=hero-scene]", "data-reason") is not None, pg.get_attribute("[data-testid=hero-scene]", "data-reason") or "")
    check("no WebGL: no console errors or failed requests", not pg._errs, "; ".join(pg._errs)[:200])
    pg.close()

    # ── reduced motion ──
    pg = page(b, L, reduced=True); ready(pg); pg.wait_for_timeout(1500)
    check("reduced motion: scene is flagged motion-off", pg.get_attribute("[data-testid=hero-scene]", "data-motion") == "off")
    f0 = pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || '0'"); pg.wait_for_timeout(1500)
    f1 = pg.evaluate("document.querySelector('[data-testid=hero-canvas]').dataset.frames || '0'")
    check("reduced motion: no animation loop is running", f0 == f1, f"{f0} -> {f1}")
    check("reduced motion: hero entrance animations are off", pg.evaluate("getComputedStyle(document.querySelector('.l-hero h1')).animationName") == "none")
    check("reduced motion: sections are shown without waiting for scroll reveals", float(pg.evaluate("getComputedStyle(document.querySelector('#evidence h2')).opacity")) == 1.0)
    check("reduced motion: the gap timeline is static and complete", pg.get_attribute("#gap", "data-phase") == "3" and pg.evaluate("document.querySelector('#gap').getBoundingClientRect().height") < 1800)
    check("reduced motion: no console errors", not pg._errs, "; ".join(pg._errs)[:200])
    pg.close()

    # ── responsive ──
    for label, (w, h) in {"desktop": (1440, 900), "laptop": (1280, 800), "tablet": (820, 1180), "phone": (390, 844)}.items():
        pg = page(b, L, w, h); ready(pg); pg.wait_for_timeout(2200)
        over, hits = 0, []
        total = pg.evaluate("document.querySelector('.landing').scrollHeight")
        y = 0
        while y < total:
            scroll_to(pg, y)
            o = pg.evaluate("(() => { const r = document.querySelector('.landing'); return Math.max(r.scrollWidth - r.clientWidth, document.documentElement.scrollWidth - innerWidth); })()")
            over = max(over, o); y += h * 0.8
        check(f"{label}: no horizontal overflow from top to bottom", over <= 0, f"{over}px")
        scroll_to(pg, 0)
        box1 = pg.locator("[data-testid=hero-console]").bounding_box(); box2 = pg.locator("[data-testid=hero-research]").bounding_box()
        inside = all(bb and bb["x"] >= 0 and bb["x"] + bb["width"] <= w and bb["y"] + bb["height"] <= h for bb in (box1, box2))
        check(f"{label}: both hero CTAs are fully on screen", inside, f"{box1} {box2}" if not inside else "")
        check(f"{label}: CTAs are touch-sized", box1["height"] >= 44 and box2["height"] >= 44, f"{box1['height']:.0f}px")
        hb = pg.locator("[data-testid=hero] h1").bounding_box()
        check(f"{label}: headline fits the width", hb["x"] >= 0 and hb["x"] + hb["width"] <= w + 1, f"{hb['width']:.0f}px")
        if w >= 1100:
            # The hero is two columns (copy left, globe right). Guards against the copy spreading across the satellite.
            check(f"{label}: hero copy stays in the left column", hb["x"] < 100 and hb["width"] < 700, f"x={hb['x']:.0f}, width={hb['width']:.0f}")
        # the hero copy must not run into the globe's brightest part (CTAs sit above the globe's top edge on narrow screens)
        if w < 1000:
            gb = pg.evaluate("document.querySelector('.l-actions').getBoundingClientRect().bottom")
            check(f"{label}: the CTAs sit in the upper part of the hero", gb < h * 0.62, f"bottom at {gb:.0f}px of {h}")
        check(f"{label}: 3D scene ready", scene(pg) == "ready", scene(pg))
        tex = [u for u in pg._reqs if "blue-marble" in u]
        check(f"{label}: texture size suits the screen", ("1024" in tex[0]) == (w < 700), tex[0].split("/")[-1] if tex else "none")
        check(f"{label}: no console errors", not pg._errs, "; ".join(pg._errs)[:160])
        pg.close()

    # ── the cadence labels sit centred under the timeline, clear of its ticks ──
    label_js = """(sel) => { const q = (s) => document.querySelector(s).getBoundingClientRect();
        const l = document.querySelector(sel), g = document.createRange(); g.selectNodeContents(l); const t = g.getBoundingClientRect();
        const line = q('.g-axis-line'), tick = Math.max(...['.tick.t0', '.tick.tm', '.tick.t1'].map((s) => q(s).bottom));
        const cad = q('#gap .cad');
        return { off: Math.abs((t.left + t.right) / 2 - (line.left + line.right) / 2), under: t.top - tick, clear: cad.top - t.bottom, lines: g.getClientRects().length }; }"""
    for w, h in [(1920, 1080), (1440, 900), (1280, 800), (820, 1180), (768, 1024), (390, 844), (360, 740)]:
        pg = page(b, L, w, h); ready(pg)
        top = section_top(pg, "#gap")
        span = pg.evaluate("document.querySelector('#gap').getBoundingClientRect().height - document.querySelector('.landing').clientHeight")
        bad = []
        for p, sel in [(0.38, ".gap-brace:not(.gap-brace-2)"), (0.95, ".gap-brace-2")]:
            scroll_to(pg, top + span * p); pg.wait_for_timeout(700)
            m = pg.evaluate(label_js, sel)
            if not (m["off"] <= 2 and m["under"] >= 2 and m["clear"] >= 0 and m["lines"] == 1):
                bad.append(f"{sel} {m}")
        check(f"{w}px: both cadence labels are centred under the timeline, on one line, clear of the ticks", not bad, "; ".join(bad))
        pg.close()

    # ── narrow phones: nothing sits on top of the hero buttons ──
    for w, h in [(360, 640), (360, 740), (360, 800)]:
        pg = page(b, L, w, h); ready(pg); pg.wait_for_timeout(1800)
        hit = pg.evaluate("""() => ['hero-console', 'hero-research'].map((id) => {
            const el = document.querySelector(`[data-testid=${id}]`), r = el.getBoundingClientRect();
            const pts = [[.5, .5], [.12, .5], [.88, .5], [.5, .15], [.5, .85]];
            const own = pts.every(([x, y]) => el.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y)));
            return { own, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, h: r.height, w: r.width, fits: el.scrollWidth <= el.clientWidth + 1 }; })""")
        check(f"{w}x{h}: both hero buttons are fully visible, unobscured and touch-sized",
              all(x["own"] and x["inside"] and x["h"] >= 44 and x["w"] >= 44 and x["fits"] for x in hit), str(hit))
        for tid, sel in [("hero-console", "[data-testid=viewport]"), ("hero-research", "[data-testid=research] .rs-sec")]:
            pg.locator(f"[data-testid={tid}]").click(); pg.wait_for_selector(sel)
            check(f"{w}x{h}: tapping {tid} opens its view", pg.locator(sel).count() >= 1)
            pg.go_back(); pg.wait_for_selector("[data-testid=landing]")
        pg.close()

    # ── landing code is not loaded by the Console ──
    pg = page(b, BASE + "?source=demo&run=demo-holdout&f=5"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(1000)
    check("the Console does not download the landing page or three.js", not any(re.search(r"/(earth|Landing)-[\w-]+\.js", u) for u in pg._reqs))
    pg.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        exe = os.environ.get("CHROME_PATH", "/usr/bin/google-chrome")
        b = p.chromium.launch(executable_path=exe, args=GL)
        b2 = p.chromium.launch(executable_path=exe, args=NOGL)
        run(b, b2)
        b.close(); b2.close()
    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)
