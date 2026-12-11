"""Before / after captures for the Console defect fixes, into screenshots/redesign-console/<label>/.

Needs a preview of the build under test on :5190 (or BASE_URL).

    python3 scripts/console_redesign_shots.py before|after

Scenarios that need a slow or broken backend use mock_backend.py (invented data, labelled "MOCK" as its sensor);
the rest use the labelled demo.
"""
import asyncio
import os
import sys
from pathlib import Path
from playwright.async_api import async_playwright
from mock_backend import Mock

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
LABEL = sys.argv[1] if len(sys.argv) > 1 else "after"
OUT = Path(__file__).resolve().parents[1] / "screenshots" / "redesign-console" / LABEL
OUT.mkdir(parents=True, exist_ok=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])

        async def page(query, w=1440, h=900, mock=None, scale=None):
            ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=scale or (2 if w < 800 else 1), accept_downloads=True)
            pg = await ctx.new_page()
            if mock:
                await mock.install(pg, BASE)
            await pg.goto(BASE + query)
            return pg

        async def done(pg, name):
            await pg.screenshot(path=str(OUT / f"{name}.png"))
            print("captured", name)
            await pg.context.close()

        # 1. one step on a slow backend: what is on screen 700 ms later?
        mock = Mock(png_delay=2.5, field_delay=2.5, meta_delay=2.5)
        pg = await page("?source=live&f=0&grid=0", mock=mock)
        await pg.wait_for_timeout(5500)
        await pg.get_by_role("button", name="Next frame").click()
        await pg.wait_for_timeout(700)
        await done(pg, "1440x900_slow-step")

        # 2. playback on a 49-frame run whose frames take 0.9 s
        mock = Mock(frames=49, png_delay=0.9)
        pg = await page("?source=live&f=0&grid=0", mock=mock)
        await pg.wait_for_timeout(3000)
        await pg.get_by_role("button", name="Play", exact=True).click()
        await pg.wait_for_timeout(6200)
        await done(pg, "1440x900_playback-49-frames-after-6s")

        # 3. a frame whose image request fails
        mock = Mock()
        mock.fail_frames = {3}
        pg = await page("?source=live&f=2&grid=0", mock=mock)
        await pg.wait_for_timeout(2000)
        await pg.get_by_role("button", name="Next frame").click()
        await pg.wait_for_timeout(1500)
        await done(pg, "1440x900_frame-failed")

        # 4. the run itself fails to load
        mock = Mock()
        mock.manifest_status = 500
        for label, w, h in (("1440x900", 1440, 900), ("390x844", 390, 844)):
            pg = await page("?source=live", w, h, mock=mock)
            await pg.wait_for_timeout(2500)
            await done(pg, f"{label}_run-load-error")

        # 5. the backend goes away while the Console is open
        mock = Mock()
        pg = await page("?source=live&f=1&grid=0", mock=mock)
        await pg.wait_for_timeout(2500)
        mock.down = True
        await pg.wait_for_timeout(11000)
        await done(pg, "1440x900_backend-stopped")

        # 6. exported PNGs (the files themselves, not the interface)
        for label, w, h in (("390x844", 390, 844), ("1280x800", 1280, 800)):
            pg = await page("?source=demo&run=demo-holdout&f=5&mode=export&insp=1", w, h)
            await pg.wait_for_timeout(2000)
            async with pg.expect_download() as dl:
                await pg.get_by_test_id("export-png").click()
            await (await dl.value).save_as(str(OUT / f"{label}_exported-file.png"))
            print("exported", label)
            await pg.context.close()

        # 7. comparison and long provenance labels next to the toolbar
        for label, w, h in (("1440x900", 1440, 900), ("1280x800", 1280, 800), ("820x1180", 820, 1180), ("390x844", 390, 844)):
            pg = await page("?source=demo&run=demo-holdout&f=5&mode=compare&insp=1", w, h)
            await pg.wait_for_timeout(2000)
            await pg.get_by_role("button", name="Side by side").click()
            if w < 1100:
                await pg.get_by_role("button", name="Close inspector").click()
            await pg.wait_for_timeout(900)
            await done(pg, f"{label}_side-by-side")
        for label, w, h in (("1440x900", 1440, 900), ("390x844", 390, 844)):
            pg = await page("?source=demo&run=demo-holdout&f=5&mode=error", w, h)
            await pg.wait_for_timeout(2000)
            await done(pg, f"{label}_error-labels")

        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
