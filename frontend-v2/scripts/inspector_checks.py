"""Phase 3B-3 checks: inspector order, metrics, export contents and the small defects.

Needs a build served on :5190 (or BASE_URL). No backend: mock_backend.py answers /api inside the browser (invented
values), and the demo is the labelled demo. Nothing here says anything about SatTSR.

    python3 scripts/inspector_checks.py
"""
import asyncio
import json
import os
import sys
from playwright.async_api import async_playwright
from mock_backend import Mock

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
HOLD = "?source=demo&run=demo-holdout"
results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


SPY = """(() => { window.__strip = []; const f = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { if (!this.canvas.isConnected) window.__strip.push({ t, right: x + this.measureText(t).width, bottom: y, w: this.canvas.width, h: this.canvas.height }); return f.apply(this, arguments); }; })()"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        errors = []

        async def page(query, w=1440, h=900, mock=None, init=None):
            ctx = await browser.new_context(viewport={"width": w, "height": h}, accept_downloads=True)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda e: errors.append(str(e)))
            if init:
                await pg.add_init_script(init)
            if mock:
                await mock.install(pg, BASE)
            await pg.goto(BASE + query)
            await pg.wait_for_selector(".app[data-fresh=true]", timeout=30000)
            await pg.wait_for_timeout(400)
            return pg

        # ───────── 1. inspector order and metrics, against known values ─────────
        pg = await page("?run=mock-run&f=3&insp=1", mock=Mock())
        order = await pg.evaluate("""() => { const ids = ['identity','prov-card','cloud-class','predictors','frame-scores'];
          const els = ids.map((i) => document.querySelector(`[data-testid=${i}]`));
          if (els.some((e) => !e)) return null;
          const tech = [...document.querySelectorAll('.insp .eyebrow')].find((e) => e.innerText.includes('Technical'));
          els.push(tech);
          return els.every((e, i) => !i || (els[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)); }""")
        check("order: identity, provenance, scene, model and baseline, results, technical details", order is True, str(order))
        ident = await pg.get_by_test_id("identity").inner_text()
        check("identity names the time, frame and run", all(s in ident for s in ("00:45Z", "Frame 4 of 9", "mock-run")), ident)
        rows = await pg.evaluate("[...document.querySelectorAll('[data-testid=frame-scores] tbody tr')].map((r) => [r.dataset.metric, ...[...r.querySelectorAll('td')].map((d) => d.innerText.trim())])")
        want = [["mae", "1.50", "1.50"], ["rmse", "2.00", "2.00"], ["mse", "4.00", "4.00"], ["psnr", "30.00", "30.00"], ["ssim", "0.9000", "0.9000"], ["fsim", "—", "—"]]
        check("metrics are the run's validation values, and a missing one is a dash", rows == want, str(rows))
        check("equal values mark neither model nor baseline as better", await pg.locator("[data-testid=frame-scores] td[data-best]").count() == 0)
        await pg.context.close()
        pg = await page("?run=mock-run&f=2&insp=1", mock=Mock())
        check("an observed frame is not scored, and says why", await pg.get_by_test_id("frame-scores").count() == 0 and "observation" in await pg.get_by_test_id("not-scored").inner_text())
        await pg.context.close()
        for mode, role in (("compare", "mixed"), ("error", "error"), ("sigma", "sigma")):
            q = "?source=demo&run=demo-season&f=21" if mode == "sigma" else HOLD + "&f=5"
            pg = await page(q + f"&mode={mode}&insp=1")
            ok = await pg.locator(f"[data-testid=prov-view][data-role={role}]").count() == 1 and await pg.get_by_test_id("predictors").count() == 1
            if mode != "sigma":
                ok = ok and await pg.get_by_test_id("frame-scores").count() == 1
            else:
                ok = ok and await pg.get_by_test_id("frame-scores").count() == 0
            check(f"{mode}: says what the view is and which model and baseline", ok)
            await pg.context.close()

        # ───────── 2. exported pictures say what they are ─────────
        cases = (
            ("observed frame", HOLD + "&f=4&mode=export", None, "_observed_DEMO", ("● OBSERVED", "frame 5 of", "view: Frame")),
            ("synthetic frame", HOLD + "&f=5&mode=export", None, "_synthetic_DEMO", ("◇ SYNTHETIC", "model: Demo interpolation", "view: Frame")),
            ("swipe comparison", HOLD + "&f=5&mode=compare", None, "_comparison_DEMO", ("contains synthetic", "left of the divider", "right of the divider", "held-out truth")),
            ("side-by-side comparison", HOLD + "&f=5&mode=compare", "Side by side", "_comparison_DEMO", ("side by side", "left: ", "right: ")),
            ("error map", HOLD + "&f=5&mode=error", None, "_error-map_DEMO", ("ERROR MAP", "not an observation", "held-out truth", "|Δ| 0 K", "10 K")),
            ("uncertainty", "?source=demo&run=demo-season&f=21&mode=sigma", None, "_uncertainty_DEMO", ("UNCERTAINTY", "stand-in", "σ 0 K", "6 K")),
        )
        for name, q, layout, tag, needed in cases:
            pg = await page(q + "&insp=1", init=SPY)
            if layout:
                await pg.get_by_role("button", name=layout, exact=True).click()
                await pg.wait_for_timeout(500)
            async with pg.expect_download() as dl:
                await pg.get_by_test_id("export-png").click()
            file = (await dl.value).suggested_filename
            lines = await pg.evaluate("window.__strip")
            text = " ".join(l["t"] for l in lines)
            fits = bool(lines) and all(l["right"] <= l["w"] and l["bottom"] <= l["h"] for l in lines)
            plain = " ".join(text.replace("·", " ").split())
            missing = [s for s in needed + ("DEMO DATA", "demo-", "Z") if " ".join(s.replace("·", " ").split()) not in plain]
            wrong = name != "observed frame" and "● OBSERVED" in text
            check(f"export, {name}: full strip inside the image, file named {tag}", fits and not missing and not wrong and tag in file, f"{file} missing={missing} {text[:200]}")
            await pg.context.close()

        # ───────── 3. export panel with a (mock) live backend ─────────
        pg = await page("?run=mock-run&f=3&mode=export&insp=1", mock=Mock())
        hrefs = await pg.evaluate("[...document.querySelectorAll('.insp a')].map((a) => a.getAttribute('href'))")
        check("live: frame NetCDF, run NetCDF and validation are linked", all(any(h.endswith(s) for h in hrefs) for s in ("/frames/3/download.nc", "/runs/mock-run/download", "/runs/mock-run/validation")), str(hrefs))
        check("live: no report link for a run that has no report", not any(h.endswith("/report") for h in hrefs), str(hrefs))
        await pg.get_by_test_id("export-original").click()
        await pg.wait_for_selector("[data-testid=animation-error]", timeout=10000)
        check("an animation the backend does not have is said to be missing", "no rendered frames" in await pg.get_by_test_id("animation-error").inner_text())
        await pg.route(BASE + "api/runs/mock-run/animations/original.webp", lambda r: r.fulfill(status=200, content_type="image/webp", body=b"RIFF0000WEBP"))
        async with pg.expect_download() as dl:
            await pg.get_by_test_id("export-original").click()
        file = (await dl.value).suggested_filename
        check("the observed-only animation's file name says what it holds", "observed-only" in file, file)
        asked = []
        pg.on("request", lambda r: asked.append(r.url))
        blocked = pg.get_by_test_id("export-interpolated")
        off = await blocked.is_disabled()
        await blocked.click(force=True)
        await pg.wait_for_timeout(500)
        check("the all-frames animation is off, with the reason shown", off and "synthetic" in await pg.get_by_test_id("animation-blocked").inner_text())
        check("the all-frames animation is never requested", not any("interpolated" in u for u in asked), str(asked))
        await pg.context.close()

        # ───────── 3b. batch export: no unlabelled pictures ─────────
        ctx = await browser.new_context(viewport={"width": 1440, "height": 900})
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errors.append(str(e)))
        await Mock().install(pg, BASE)
        job = lambda i, fmt: dict(job_id=i * 12, run_id="mock-run", format=fmt, state="done", done=9, total=9, created_at="2025-01-01T00:00:00Z", error=None, filename=f"{i}.zip")
        await pg.route(BASE + "api/exports?*", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps([job("a", "nc"), job("b", "png")])))
        await pg.goto(BASE + "?view=research&run=mock-run&s=reports")
        await pg.wait_for_selector("[data-testid=export-jobs] tbody tr", timeout=30000)
        jobs = pg.get_by_test_id("export-jobs")
        check("batch export: PNG cannot be chosen, and says why", await jobs.locator("option[value=png]").is_disabled() and "synthetic" in await pg.get_by_test_id("png-blocked").inner_text())
        links = await jobs.locator("a").evaluate_all("(a) => a.map((x) => x.getAttribute('href'))")
        check("batch export: a finished NetCDF job downloads, a PNG job does not", len(links) == 1 and "aaaa" in links[0], str(links))
        await ctx.close()

        pg = await page(HOLD + "&f=5&mode=export&insp=1")
        check("demo: no backend files are offered", await pg.locator(".insp a").count() == 0 and await pg.get_by_test_id("export-animation").count() == 0)
        await pg.context.close()

        # ───────── 4. the small defects ─────────
        cut = []
        for w, h in ((390, 844), (700, 900), (820, 1180), (1100, 800), (1280, 800), (1440, 900)):
            for q in (HOLD + "&f=4&mode=compare", HOLD + "&f=4&mode=sigma", HOLD + "&f=5&mode=winds"):
                pg = await page(q, w, h)
                got = await pg.evaluate("""() => [...document.querySelectorAll('[data-testid=blocked-notice], [data-testid=blocked-notice] b, [data-testid=blocked-notice] .why')]
                  .filter((e) => getComputedStyle(e).position !== 'absolute' && e.scrollWidth > e.clientWidth + 1).map((e) => e.innerText)""")
                if got:
                    cut.append(f"{w}: {got}")
                await pg.context.close()
        check("no unavailable-mode label is cut off (3 modes, 6 widths)", not cut, "; ".join(cut)[:300])

        over = []
        for w, h in ((360, 740), (390, 844), (1440, 900)):
            for q in (HOLD + "&f=5", HOLD + "&f=5&mode=compare", HOLD + "&f=5&mode=error"):
                pg = await page(q, w, h)
                box = await pg.locator(".vp-img").bounding_box()
                await pg.mouse.move(box["x"] + box["width"] * .45, box["y"] + box["height"] * .5)
                await pg.wait_for_selector("[data-testid=readout]")
                got = await pg.evaluate("""() => { const r = document.querySelector('[data-testid=readout]').getBoundingClientRect(), i = document.querySelector('.vp-img').getBoundingClientRect();
                  const c = document.querySelector('.cap-mid'); return { over: r.bottom - i.top, cut: c.scrollWidth - c.clientWidth }; }""")
                if got["over"] > .5 or got["cut"] > 1:
                    over.append(f"{w} {q[-12:]}: {got}")
                await pg.context.close()
        check("the cursor readout never covers the picture, and is not cut off", not over, "; ".join(over)[:300])

        check("no uncaught page errors", not errors, "; ".join(errors)[:300])
        await browser.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)


asyncio.run(main())
