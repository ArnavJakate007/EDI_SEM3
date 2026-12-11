"""Inspector, metrics and export screenshots (Phase 3B-3), into screenshots/redesign-console/inspector/<label>/.

Needs a preview of the build under test on :5190 (or BASE_URL).

    python3 scripts/console_inspector_shots.py before|after

Everything pictured is the labelled demo. `*-full` shots use a tall window so the whole panel is visible at once;
`png-*` files are the exported images themselves.
"""
import asyncio
import os
import sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
LABEL = sys.argv[1] if len(sys.argv) > 1 else "after"
OUT = Path(__file__).resolve().parents[1] / "screenshots" / "redesign-console" / "inspector" / LABEL
HOLD = "?source=demo&run=demo-holdout"
STATES = {
    "observed": HOLD + "&f=4",
    "synthetic": HOLD + "&f=5",
    "compare": HOLD + "&f=5&mode=compare",
    "error": HOLD + "&f=5&mode=error",
    "uncertainty": "?source=demo&run=demo-season&f=21&mode=sigma",
    "export": HOLD + "&f=5&mode=export",
    "unavailable": HOLD + "&f=4&mode=compare",
}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])

        async def page(query, w, h):
            ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2 if w < 800 else 1, accept_downloads=True)
            pg = await ctx.new_page()
            await pg.goto(BASE + query + "&insp=1")
            await pg.wait_for_selector(".app[data-fresh=true]", timeout=30000)
            await pg.evaluate("document.fonts.ready.then(() => 0)")
            await pg.wait_for_timeout(700)
            return pg

        for w, h, suffix in ((1440, 900, ""), (1280, 800, ""), (390, 844, ""), (1440, 1900, "-full")):
            for name, query in STATES.items():
                if suffix and name == "unavailable":
                    continue
                pg = await page(query, w, h)
                await pg.screenshot(path=str(OUT / f"{1440 if suffix else w}x{900 if suffix else h}_{name}{suffix}.png"))
                await pg.context.close()

        # the exported images: the plain frame, and (where the build offers it) each analysis view
        for name in ("synthetic", "observed", "compare", "error", "uncertainty"):
            query = STATES["export"] if name == "synthetic" else STATES["observed"] + "&mode=export" if name == "observed" else STATES[name]
            pg = await page(query, 1440, 900)
            button = pg.get_by_test_id("export-png")
            if await button.count():
                async with pg.expect_download() as dl:
                    await button.click()
                await (await dl.value).save_as(OUT / f"png-{name}.png")
            await pg.context.close()

        await browser.close()
    print(f"{len(list(OUT.glob('*.png')))} files in {OUT}")


asyncio.run(main())
