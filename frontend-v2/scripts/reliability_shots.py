"""Screenshots of the failure states into screenshots/reliability/. Needs a build served on :5190 (or BASE_URL).

Everything pictured comes from mock_backend.py (flat grey frames, invented numbers), not from any SatTSR run.
The timeout views wait for the real default limit, so a run takes a little over a minute.

    python3 scripts/reliability_shots.py
"""
import asyncio
import os
from pathlib import Path
from playwright.async_api import async_playwright
from mock_backend import Mock

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
OUT = Path(__file__).resolve().parent.parent / "screenshots" / "reliability"
SIZES = ((1440, 900), (1280, 800), (820, 1180), (390, 844))


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])

        async def page(query, mock, w, h, ready="[data-testid=viewport]"):
            ctx = await browser.new_context(viewport={"width": w, "height": h})
            pg = await ctx.new_page()
            await mock.install(pg, BASE)
            await pg.goto(BASE + query)
            await pg.wait_for_selector(ready, timeout=90000)
            return pg

        async def shot(pg, name, w, h):
            await pg.wait_for_timeout(400)
            await pg.screenshot(path=str(OUT / f"{w}x{h}_{name}.png"))
            print(f"{w}x{h}_{name}", flush=True)

        for w, h in SIZES:
            for arrangement in ("side", "swipe"):
                mock = Mock()
                mock.fail_paths = {"frames/3/farneback.png", "frames/3/field/farneback"}
                pg = await page("?source=live&grid=0&f=3&mode=compare&insp=1", mock, w, h)
                await pg.wait_for_selector(".app[data-fresh=true]")
                if arrangement == "side":
                    await pg.get_by_role("button", name="Side by side", exact=True).click()
                await pg.get_by_role("group", name="Right layer").get_by_role("button", name="Baseline", exact=True).click()
                if w < 1100:
                    await pg.get_by_role("button", name="Close inspector", exact=True).click()
                await shot(pg, f"compare-baseline-unavailable-{arrangement}", w, h)
                await pg.context.close()

            mock = Mock()
            pg = await page("?source=live&grid=0&f=1", mock, w, h)
            await pg.wait_for_selector(".app[data-fresh=true]")
            mock.down = True
            await pg.keyboard.press("ArrowRight")
            await pg.wait_for_selector("[data-testid=banner][data-kind=down]", timeout=20000)
            await shot(pg, "console-backend-down", w, h)
            await pg.context.close()

            mock = Mock()
            pg = await page("?source=live&view=research", mock, w, h, ready="[data-testid=research]")
            await pg.wait_for_timeout(1500)
            mock.down = True
            await pg.wait_for_selector("[data-testid=banner][data-kind=down]", timeout=30000)
            await shot(pg, "research-backend-down", w, h)
            await pg.context.close()

        async def timeouts(w, h):
            slow_run, slow_frame = Mock(), Mock()
            slow_run.hang_paths, slow_frame.hang_paths = {"runs/mock-run"}, {"frames/3.png"}
            a = await page("?source=live", slow_run, w, h, ready="[data-testid=recovery]")
            await shot(a, "run-timed-out", w, h)
            b = await page("?source=live&grid=0&f=3", slow_frame, w, h)
            await b.wait_for_selector("[data-testid=stage-status][data-kind=failed]", timeout=90000)
            await shot(b, "frame-timed-out", w, h)
            slow_run.release.set(); slow_frame.release.set()
            await a.context.close(); await b.context.close()

        await asyncio.gather(*(timeouts(w, h) for w, h in SIZES))
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
