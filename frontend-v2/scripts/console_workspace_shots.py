"""Console screenshots for the visual redesign, into screenshots/redesign-console/workspace/<label>/ (Phase 3B-2: stage, timeline, comparison, inspector).

Needs a preview of the build under test on :5190 (or BASE_URL).

    python3 scripts/console_workspace_shots.py before|after [WIDTHxHEIGHT ...]

Normal states use the labelled demo. Loading, failure and recovery states use mock_backend.py (invented flat-grey
frames); nothing pictured comes from a real SatTSR run.
"""
import asyncio
import os
import sys
from pathlib import Path
from playwright.async_api import async_playwright
from mock_backend import Mock

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
LABEL = sys.argv[1] if len(sys.argv) > 1 else "after"
OUT = Path(__file__).resolve().parents[1] / "screenshots" / "redesign-console" / "workspace" / LABEL
SIZES = [(1920, 1080), (1440, 900), (1280, 800), (1100, 800), (820, 1180), (390, 844)]
DEMO = "?source=demo&run=demo-holdout&f=5"


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[2:]
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])

        for w, h in SIZES:
            if only and f"{w}x{h}" not in only:
                continue

            async def page(query, mock=None, ready=".app[data-fresh=true]"):
                ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 800 else 1)
                pg = await ctx.new_page()
                if mock:
                    await mock.install(pg, BASE)
                await pg.goto(BASE + query)
                await pg.wait_for_selector(ready, timeout=30000)
                await pg.evaluate("document.fonts.ready.then(() => 0)")
                return pg

            async def done(pg, name, hover=None):
                if hover:
                    box = await pg.get_by_test_id("viewport").bounding_box()
                    await pg.mouse.move(box["x"] + box["width"] * hover[0], box["y"] + box["height"] * hover[1])
                await pg.wait_for_timeout(700)
                await pg.screenshot(path=str(OUT / f"{w}x{h}_{name}.png"))
                await pg.context.close()

            for name, query, hover in (
                ("observe-observed", "?source=demo&run=demo-holdout&f=4", None),
                ("observe-synthetic", DEMO, (0.46, 0.5)),
                ("compare-swipe", DEMO + "&mode=compare", (0.35, 0.5)),
                ("error", DEMO + "&mode=error", (0.46, 0.5)),
                ("uncertainty", "?source=demo&run=demo-season&f=21&mode=sigma", None),
                ("uncertainty-unavailable", DEMO + "&mode=sigma", None),
                ("winds", DEMO + "&mode=winds", None),
                ("export", DEMO + "&mode=export", None),
                ("inspector", DEMO + "&insp=1", None),
            ):
                if name == "inspector" and w >= 1100:
                    continue  # the inspector is always open at this width
                await done(await page(query), name, hover)

            pg = await page(DEMO + "&mode=compare&insp=1")
            await pg.get_by_role("button", name="Side by side", exact=True).click()
            if w < 1100:
                await pg.get_by_role("button", name="Close inspector", exact=True).click()
            await done(pg, "compare-side")

            # ── 49-frame run: timeline density, hover preview ──
            await done(await page("?source=demo&run=demo-season&f=21"), "long-run")
            pg = await page("?source=demo&run=demo-season&f=21")
            box = await pg.get_by_test_id("track").bounding_box()
            await pg.mouse.move(box["x"] + box["width"] * .7, box["y"] + box["height"] / 2)
            await done(pg, "long-run-hover")

            mock = Mock(frames=49)
            pg = await page("?source=live&f=2&grid=0", mock)
            mock.png_delay = 30
            await pg.get_by_role("button", name="Play", exact=True).click()
            await pg.wait_for_selector("[data-testid=stage-status][data-kind=buffering]", timeout=15000)
            await done(pg, "state-buffering")

            # ── collapsed inspector (desktop only; absent before 3B-2) ──
            if w >= 1100:
                for name, query, side in (("collapsed-observe", DEMO, False), ("collapsed-side", DEMO + "&mode=compare", True)):
                    pg = await page(query)
                    if side:
                        await pg.get_by_role("button", name="Side by side", exact=True).click()
                    toggle = pg.get_by_test_id("insp-collapse")
                    if await toggle.count():
                        await toggle.click()
                        await done(pg, name)
                    else:
                        await pg.context.close()

            # ── loading, stale, failed, partly failed, recovery (mock) ──
            await done(await page("?source=live&f=0&grid=0", Mock(png_delay=30), ready="[data-testid=stage-status]"), "state-loading")

            mock = Mock()
            pg = await page("?source=live&f=2&grid=0", mock)  # frame 4 has not been fetched for anything yet
            mock.png_delay = 30
            await pg.keyboard.press("ArrowRight")
            await done(pg, "state-stale")

            mock = Mock()
            mock.fail_frames = {3}
            await done(await page("?source=live&f=3&grid=0", mock, ready="[data-testid=stage-status][data-kind=failed]"), "state-failed")

            mock = Mock()
            mock.fail_paths = {"frames/3/farneback.png", "frames/3/field/farneback"}
            pg = await page("?source=live&f=3&grid=0&mode=compare&insp=1", mock)
            await pg.get_by_role("button", name="Side by side", exact=True).click()
            await pg.get_by_role("group", name="Right layer").get_by_role("button", name="Baseline", exact=True).click()
            if w < 1100:
                await pg.get_by_role("button", name="Close inspector", exact=True).click()
            await done(pg, "state-partial-comparison")

            mock = Mock()
            mock.manifest_status = 500
            await done(await page("?source=live", mock, ready="[data-testid=recovery]"), "state-recovery")
            print("captured", f"{w}x{h}", flush=True)

        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
