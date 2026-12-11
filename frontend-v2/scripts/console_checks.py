"""Console behaviour under a slow, failing or vanishing backend, plus provenance labels on screen and in exports.

Needs a build served on :5190 (or BASE_URL). No backend: mock_backend.py answers /api inside the browser, so this
checks the frontend's handling only and is not a validation of any real backend.

    python3 scripts/console_checks.py
"""
import asyncio
import os
import sys
from playwright.async_api import async_playwright
from mock_backend import Mock, grey_of

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
LIVE = "?source=live&grid=0"
results: list[tuple[str, bool]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


# What the user is looking at: which frame is selected, whether the Console calls it current, and which frame's
# picture is really on the canvas (the mock encodes the index as a grey level).
STATE = """() => {
  const app = document.querySelector('.app'), vp = document.querySelector('[data-testid=viewport]');
  const c = vp.querySelector('canvas'), d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data;
  const st = document.querySelector('[data-testid=stage-status]');
  const cov = [...document.querySelectorAll('.insp .kv dt')].find(x => x.textContent === 'coverage');
  return { frame: Number(app.dataset.frame), fresh: app.dataset.fresh === 'true', grey: d[0], stale: vp.dataset.stale === 'true',
           kind: st ? st.dataset.kind : null, text: st ? st.innerText : '', coverage: cov ? cov.nextElementSibling.textContent : null,
           chips: document.querySelectorAll('[data-testid=chip]').length, time: document.querySelector('[data-testid=tl-time]').textContent };
}"""


def shown_frame(grey: int) -> int:
    return round((grey - 20) / 4)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        errors: list[str] = []

        async def page(query, mock=None, w=1440, h=900, scale=1, init=None, ready="[data-testid=viewport]"):
            ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale, accept_downloads=True)
            if init:
                await ctx.add_init_script(init)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda x: errors.append(str(x)))
            if mock:
                await mock.install(pg, BASE)
            await pg.goto(BASE + query)
            await pg.wait_for_selector(ready, timeout=30000)
            return pg

        async def settled(pg, ms=20000):
            await pg.wait_for_function("document.querySelector('.app').dataset.fresh === 'true'", timeout=ms)
            await pg.wait_for_timeout(150)

        state = lambda pg: pg.evaluate(STATE)
        button = lambda pg, name: pg.get_by_role("button", name=name, exact=True)

        # ───────── 1. stale frame ─────────
        mock = Mock(png_delay=1.5, meta_delay=1.5)
        pg = await page(LIVE + "&f=0", mock)
        s = await state(pg)
        check("first load says which frame is loading", s["kind"] == "loading" and "frame 1" in s["text"] and s["chips"] == 0, s["text"])
        await settled(pg)
        await pg.wait_for_selector("[data-testid=cloud-class]", timeout=10000)
        await button(pg, "Next frame").click()
        await pg.wait_for_timeout(400)
        s = await state(pg)
        check("after a step the old picture is dimmed and marked stale", s["stale"] and not s["fresh"] and shown_frame(s["grey"]) == 0, str(s))
        check("the stage names the frame being loaded and the frame still shown", "frame 2" in s["text"] and "00:15Z" in s["text"] and "frame 1" in s["text"] and "00:00Z" in s["text"], s["text"])
        check("no previous-frame metadata under the new time", s["coverage"] == "…" and await pg.get_by_test_id("meta-loading").count() == 1, str(s["coverage"]))
        box = await pg.get_by_test_id("viewport").bounding_box()
        await pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        await pg.wait_for_timeout(100)
        readout = await pg.get_by_test_id("readout").inner_text()
        check("no previous-frame values in the readout", " K" not in readout and "loading" in readout, readout.replace("\n", " | "))
        await pg.mouse.move(5, 400)  # the hover marker would otherwise sit on the sampled pixel
        await settled(pg)
        await pg.wait_for_selector("[data-testid=cloud-class]", timeout=10000)
        s = await state(pg)
        check("once loaded: picture, time and metadata are all the same frame", s["frame"] == 1 and shown_frame(s["grey"]) == 1 and s["coverage"].startswith("11.0%") and s["kind"] is None, str(s))
        await pg.context.close()

        mock = Mock(png_delay=1.5)
        pg = await page(LIVE + "&f=2&mode=export&insp=1", mock)
        await settled(pg)
        await button(pg, "Next frame").click()
        await pg.wait_for_timeout(200)
        check("PNG export is disabled while the picture is stale", await pg.get_by_test_id("export-png").is_disabled() and await pg.get_by_test_id("export-wait").count() == 1)
        await settled(pg)
        check("PNG export is enabled once the frame is on screen", await pg.get_by_test_id("export-png").is_enabled())
        await pg.context.close()

        mock = Mock(field_delay=1.2)
        pg = await page(LIVE + "&f=1&mode=error&insp=1", mock)
        await settled(pg)
        mae1 = await pg.get_by_test_id("mae").inner_text()
        await button(pg, "Next frame").click(); await button(pg, "Next frame").click()
        await pg.wait_for_timeout(300)
        check("error mode withholds the previous frame's numbers while loading", mae1 != "…" and await pg.get_by_test_id("mae").inner_text() == "…", mae1)
        await settled(pg)
        check("error mode numbers return for the new frame", await pg.get_by_test_id("mae").inner_text() != "…")
        await pg.context.close()

        # ───────── 2. playback ─────────
        async def play_and_sample(pg, mock, seconds):
            samples = []
            await button(pg, "Play").click()
            end = asyncio.get_running_loop().time() + seconds
            while asyncio.get_running_loop().time() < end:
                samples.append(await state(pg))
                await pg.wait_for_timeout(80)
            return samples

        def report(label, samples, mock, frames, at_least):
            seq = [samples[0]["frame"]]
            for s in samples[1:]:
                if s["frame"] != seq[-1]:
                    seq.append(s["frame"])
            mismatched = [s for s in samples if s["fresh"] and shown_frame(s["grey"]) != s["frame"]]
            skipped = [(a, b) for a, b in zip(seq, seq[1:]) if b != (a + 1) % frames]
            check(f"{label}: playback keeps moving through slow frames", len(seq) - 1 >= at_least, f"{len(seq) - 1} advances")
            check(f"{label}: every frame is shown in order, none skipped", not skipped, str(skipped[:4]))
            check(f"{label}: the picture always matches the selected frame", not mismatched and not any(s["stale"] for s in samples), str(mismatched[:2]))
            check(f"{label}: buffering is shown while waiting", any(s["kind"] == "buffering" for s in samples))
            check(f"{label}: at most two image requests in flight", mock.peak["png"] <= 2, f"peak {mock.peak['png']}")

        mock = Mock(frames=9, png_delay=0.9, meta_delay=1.2)
        pg = await page(LIVE + "&f=0", mock)
        await settled(pg)
        report("9 frames, 0.9 s each", await play_and_sample(pg, mock, 16), mock, 9, 12)
        check("9 frames: metadata requests never pile up", mock.peak["meta"] <= 1, f"peak {mock.peak['meta']}")
        await button(pg, "Pause").click()
        held = (await state(pg))["frame"]
        await pg.wait_for_timeout(2500)
        check("pause holds the frame, even with a load in progress", (await state(pg))["frame"] == held)
        await button(pg, "4×").click(); await button(pg, "Play").click(); await pg.wait_for_timeout(3500)
        check("playback resumes after a pause, at another speed", (await state(pg))["frame"] != held)
        await pg.context.close()

        mock = Mock(frames=49, png_delay=0.6)
        pg = await page(LIVE + "&f=0", mock)
        await settled(pg)
        # 45 s is more than one full loop, so the second pass meets frames the 40-image cache has already dropped.
        report("49 frames, 0.6 s each", await play_and_sample(pg, mock, 45), mock, 49, 55)
        await pg.context.close()

        # Demo playback must not flash a loading state in the inspector between frames.
        pg = await page("?source=demo&run=demo-holdout&f=0&insp=1")
        await settled(pg)
        await pg.evaluate("""() => { window.__flashes = 0; new MutationObserver(() => { if (document.querySelector('[data-testid=meta-loading]')) window.__flashes++; })
            .observe(document.querySelector('[data-testid=inspector]'), { childList: true, subtree: true }); }""")
        await button(pg, "Play").click(); await pg.wait_for_timeout(4000)
        check("demo playback shows no loading flash in the inspector", await pg.evaluate("window.__flashes") <= 1 and (await state(pg))["frame"] >= 5, f"{await pg.evaluate('window.__flashes')} flashes, frame {(await state(pg))['frame']}")
        await pg.context.close()

        mock = Mock(frames=9)
        pg = await page(LIVE + "&f=0&play=1", mock)
        await pg.wait_for_timeout(1500)
        a = (await state(pg))["frame"]; await pg.wait_for_timeout(1500); b = (await state(pg))["frame"]
        check("a fast backend plays at the chosen speed", a != b, f"{a} -> {b}")
        await pg.context.close()

        # ───────── 3. failed requests ─────────
        mock = Mock(frames=9, png_delay=0.2)
        mock.fail_frames = {4}
        pg = await page(LIVE + "&f=2", mock)
        await settled(pg)
        await button(pg, "Play").click()
        await pg.wait_for_function("document.querySelector('[data-testid=stage-status][data-kind=stopped]') !== null", timeout=15000)
        s = await state(pg)
        check("a failed next frame stops playback, on the last good frame", s["frame"] == 3 and shown_frame(s["grey"]) == 3 and await button(pg, "Play").count() == 1, str(s))
        check("the notice names the frame that failed", "frame 5" in s["text"] and "01:00Z" in s["text"], s["text"])
        await pg.wait_for_timeout(2000)
        asked = sum(1 for _, path in mock.log if path.endswith("frames/4.png"))
        check("a failed frame is not requested over and over", asked <= 2, f"{asked} requests")
        stage = await pg.get_by_test_id("viewport").bounding_box()
        await pg.mouse.move(stage["x"] + stage["width"] / 2, stage["y"] + stage["height"] / 2)
        await pg.keyboard.press("ArrowRight")
        await pg.wait_for_function("document.querySelector('[data-testid=stage-status][data-kind=failed]') !== null", timeout=10000)
        await pg.mouse.move(stage["x"] + 200, stage["y"] + 200); await pg.mouse.down(); await pg.mouse.up()
        s = await state(pg)
        check("a failed frame shows no earlier picture, label or numbers", s["chips"] == 0 and s["grey"] < 20 and "frame 5" in s["text"], str(s))
        mock.fail_frames = set()
        await pg.get_by_test_id("stage-retry").click()
        await settled(pg)
        s = await state(pg)
        check("retry loads the frame", s["frame"] == 4 and shown_frame(s["grey"]) == 4 and s["kind"] is None, str(s))
        await button(pg, "Play").click(); await pg.wait_for_timeout(2000)
        check("playback runs again after the retry", (await state(pg))["frame"] != 4)
        await pg.context.close()

        mock = Mock(frames=9, png_delay=0.2)
        mock.fail_frames = {3}
        pg = await page(LIVE + "&f=1", mock)
        await settled(pg)
        await button(pg, "Play").click()
        await pg.wait_for_function("document.querySelector('[data-testid=stage-status][data-kind=stopped]') !== null", timeout=15000)
        mock.fail_frames = set()
        await pg.get_by_test_id("stage-retry").click()
        await pg.wait_for_timeout(2500)
        s = await state(pg)
        check("retrying from the notice resumes playback through the frame", s["frame"] not in (1, 2) and await button(pg, "Pause").count() == 1, str(s))
        await pg.context.close()

        mock = Mock()
        mock.fail_meta = {2}
        pg = await page(LIVE + "&f=2&insp=1", mock)
        await pg.wait_for_selector("[data-testid=meta-error]", timeout=10000)
        s = await state(pg)
        check("failed metadata is reported, and the picture still shows", s["fresh"] and s["coverage"] == "—" and shown_frame(s["grey"]) == 2)
        mock.fail_meta = set()
        await pg.locator(".insp .link", has_text="Retry").click()
        await pg.wait_for_timeout(600)
        check("retrying metadata fills the scene details", ((await state(pg))["coverage"] or "").startswith("12.0%"))
        await pg.context.close()

        mock = Mock(frames=49, png_delay=0.7)
        pg = await page(LIVE + "&f=0", mock)
        await settled(pg)
        track = await pg.get_by_test_id("track").bounding_box()
        for k in range(1, 25):
            await pg.mouse.click(track["x"] + track["width"] * k / 25, track["y"] + 20)
        await settled(pg)
        s = await state(pg)
        asked = sum(1 for _, path in mock.log if path.endswith(".png"))
        # Two frame loads, plus the two parent thumbnails of a frame that has settled.
        check("fast scrubbing keeps requests bounded and lands on the selected frame", mock.peak["png"] <= 4 and shown_frame(s["grey"]) == s["frame"] and asked < 20, f"peak {mock.peak['png']}, {asked} images for 24 jumps")
        await pg.context.close()

        # ───────── 4. recovery ─────────
        mock = Mock()
        mock.manifest_status = 500
        pg = await page("?source=live", mock, ready="[data-testid=recovery]")
        card = await pg.get_by_test_id("recovery").inner_text()
        check("run failure: says what failed, in words", "Run mock-run could not be loaded" in card and "500" in card, card.replace("\n", " | ")[:140])
        check("run failure is not called a connection failure, and shows no LIVE or down status", await pg.get_by_test_id("recovery").get_attribute("data-connection") == "false" and await pg.get_by_test_id("banner").count() == 0)
        header, panel = await pg.locator(".recover .top").bounding_box(), await pg.locator(".recover-card").bounding_box()
        check("recovery screen has its navigation at the top, above the message", header["y"] == 0 and header["y"] + header["height"] <= panel["y"], f"header y={header['y']}, card y={panel['y']}")
        check("run failure offers retry, the demo and both views", await pg.get_by_test_id("recovery-retry").count() == 1 and await pg.get_by_test_id("recovery-demo").count() == 1 and await pg.get_by_test_id("nav-research").count() == 1 and await pg.get_by_test_id("nav-console").count() == 1)
        mock.manifest_status = 200
        await pg.get_by_test_id("recovery-retry").click()
        await pg.wait_for_selector("[data-testid=viewport]")
        await settled(pg)
        check("retry recovers the Console", "LIVE" in (await pg.get_by_test_id("banner").inner_text()).upper())
        await pg.context.close()

        mock = Mock()
        mock.manifest_status, mock.second_run = 500, True
        pg = await page("?source=live", mock, ready="[data-testid=recovery]")
        await pg.get_by_test_id("recovery-runs").select_option("mock-run-b")
        await pg.wait_for_selector("[data-testid=viewport]")
        await settled(pg)
        check("another run can be opened from the recovery screen", await pg.get_by_test_id("run-select").input_value() == "mock-run-b")
        await pg.context.close()

        mock = Mock()
        mock.drop_at = "runs/mock-run"
        pg = await page("?source=live", mock, ready="[data-testid=recovery]")
        card = await pg.get_by_test_id("recovery").inner_text()
        banner = await pg.get_by_test_id("banner").inner_text()
        check("connection failure is identified as one", "backend is not responding" in card.lower() and await pg.get_by_test_id("recovery").get_attribute("data-connection") == "true", card.replace("\n", " | ")[:120])
        check("connection failure never shows LIVE", "not responding" in banner.lower() and "live" not in banner.lower(), banner)
        # mark this screen, so that the one waited for is the one the retry produced and not the one already there
        await pg.evaluate("document.querySelector('[data-testid=recovery]').dataset.before = '1'")
        await pg.get_by_test_id("recovery-retry").click()
        await pg.wait_for_selector("[data-testid=recovery]:not([data-before])")
        check("retry while still down stays on the recovery screen", await pg.get_by_test_id("recovery").get_attribute("data-connection") == "true")
        mock.drop_at, mock.down = None, False
        await pg.get_by_test_id("recovery-retry").click()
        await pg.wait_for_selector("[data-testid=viewport]")
        await settled(pg)
        check("retry after the backend returns recovers", "LIVE" in (await pg.get_by_test_id("banner").inner_text()).upper())
        await pg.context.close()

        mock = Mock()
        mock.manifest_status = 500
        pg = await page("?source=live", mock, ready="[data-testid=recovery]", w=390, h=844)
        check("recovery screen fits a phone", await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth && document.querySelector('.recover').scrollWidth <= window.innerWidth"))
        await pg.get_by_test_id("recovery-demo").click()
        await pg.wait_for_selector("[data-testid=viewport]")
        check("the demo opens from the recovery screen, labelled", "demo" in (await pg.get_by_test_id("banner").inner_text()).lower() and "source=demo" in pg.url)
        await pg.context.close()

        mock = Mock()
        pg = await page(LIVE + "&f=1", mock)
        await settled(pg)
        mock.down = True
        await pg.wait_for_function("document.querySelector('[data-testid=banner]').dataset.kind === 'down'", timeout=15000)
        banner = (await pg.get_by_test_id("banner").inner_text()).lower()
        check("an idle Console notices the backend has stopped and drops LIVE", "not responding" in banner and "live" not in banner, banner)
        mock.down = False
        await pg.wait_for_function("document.querySelector('[data-testid=banner]').dataset.kind === 'live'", timeout=15000)
        check("LIVE returns when the backend does", True)
        mock.down = True
        await button(pg, "Next frame").click(); await button(pg, "Next frame").click()
        await pg.wait_for_function("document.querySelector('[data-testid=banner]').dataset.kind === 'down'", timeout=8000)
        s = await state(pg)
        check("a failed load checks the backend at once, and shows no earlier picture", s["kind"] == "failed" and s["chips"] == 0, str(s))
        await pg.context.close()

        # ───────── 5. exported PNG ─────────
        SPY = """(() => { window.__strip = []; const f = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (t, x, y) { if (!this.canvas.isConnected) window.__strip.push({ t, right: x + this.measureText(t).width, bottom: y, w: this.canvas.width, h: this.canvas.height }); return f.apply(this, arguments); }; })()"""
        for w, h, scale in ((390, 844, 2), (390, 844, 1), (700, 900, 1), (1280, 800, 1), (1440, 900, 2)):
            pg = await page("?source=demo&run=demo-holdout&f=5&mode=export&insp=1", w=w, h=h, scale=scale, init=SPY)
            await settled(pg)
            async with pg.expect_download() as dl:
                await pg.get_by_test_id("export-png").click()
            path = await (await dl.value).path()
            lines = await pg.evaluate("window.__strip")
            text = " ".join(l["t"] for l in lines)
            fits = bool(lines) and all(l["right"] <= l["w"] and l["bottom"] <= l["h"] for l in lines)
            whole = all(s in text for s in ("SYNTHETIC", "not an", "observation", "demo-holdout", "01:15Z")) and any("DEMO DATA" in l["t"] for l in lines)
            check(f"export at {w} px, {scale}×: every label inside the image, DEMO DATA whole", fits and whole and os.path.getsize(path) > 1000, f"{len(lines)} line(s), image {lines[0]['w'] if lines else 0} px wide")
            await pg.context.close()

        # ───────── 6. provenance labels on the stage ─────────
        LABELS = """() => {
          const r = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
          const vp = document.querySelector('[data-testid=viewport]'), chips = [...vp.querySelectorAll('[data-testid=chip]')], tools = r(vp.querySelector('.tools'));
          const bad = [], V = r(vp), side = vp.dataset.arrangement === 'side', stacked = side && vp.dataset.stack !== undefined;
          chips.forEach((c, i) => {
            const b = r(c);
            if (hit(b, tools)) bad.push('under the toolbar: ' + c.innerText);
            if (b.left < V.left - .5 || b.right > V.right + .5 || b.top < V.top - .5) bad.push('outside the stage: ' + c.innerText);
            if (c.scrollWidth > c.clientWidth + 1) bad.push('clipped: ' + c.innerText);
            if (chips.slice(i + 1).some(o => hit(b, r(o)))) bad.push('overlaps another label: ' + c.innerText);
            // side by side: left and right halves; stacked: the first label above the pictures, the second in the gap between them
            const P = r(vp.querySelector('canvas')), middle = (P.top + P.bottom) / 2;
            if (side && !stacked && (i === 0 ? b.right > V.left + V.width / 2 + .5 : b.left < V.left + V.width / 2 - .5)) bad.push('outside its pane: ' + c.innerText);
            if (stacked && (i === 0 ? b.bottom > P.top + .5 : Math.abs((b.top + b.bottom) / 2 - middle) > 20)) bad.push('outside its pane: ' + c.innerText);
          });
          return { count: chips.length, bad };
        }"""
        modes = {"observe": ("&run=demo-holdout&f=5", 1), "swipe": ("&run=demo-holdout&f=5&mode=compare", 2), "side": ("&run=demo-holdout&f=5&mode=compare", 2),
                 "error": ("&run=demo-holdout&f=5&mode=error", 1), "sigma": ("&run=demo-season&f=21&mode=sigma", 1)}
        for w, h in ((360, 740), (390, 844), (700, 900), (820, 1180), (1100, 800), (1280, 800), (1440, 900), (1920, 1080)):
            problems = []
            for name, (q, count) in modes.items():
                pg = await page("?source=demo" + q + ("&insp=1" if name == "side" else ""), w=w, h=h)
                await settled(pg)
                if name == "side":
                    await button(pg, "Side by side").click()
                    if w < 1100:
                        await button(pg, "Close inspector").click()
                    await pg.wait_for_timeout(500)
                got = await pg.evaluate(LABELS)
                if got["count"] != count or got["bad"]:
                    problems.append(f"{name}: {got}")
                await pg.context.close()
            check(f"{w}×{h}: every provenance label is visible and clear of controls (5 views)", not problems, "; ".join(problems)[:300])

        check("no uncaught page errors", not errors, "; ".join(errors)[:300])
        await browser.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    asyncio.run(main())
