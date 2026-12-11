"""Phase 3B-2 workspace checks: stage layout, side-by-side arrangement, inspector collapse, timeline.

Needs a build served on :5190 (or BASE_URL). Uses the labelled demo only.

    python3 scripts/workspace_checks.py
"""
import asyncio
import os
import sys
from playwright.async_api import async_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
HOLDOUT = "?source=demo&run=demo-holdout&f=5"
LONG = "?source=demo&run=demo-season&f=21"
SIZES = [(360, 740), (390, 844), (700, 900), (820, 1180), (1100, 800), (1280, 800), (1440, 900), (1920, 1080)]
results: list[tuple[str, bool]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""), flush=True)


# Controls and labels that lie on the area the picture is drawn in. The swipe handle belongs there, and so does a
# second label in the gap between stacked panes.
ON_PICTURE = """() => {
  const r = (e) => e.getBoundingClientRect(), vp = document.querySelector('[data-testid=viewport]'), img = r(vp.querySelector('canvas'));
  const hit = (a) => a.width && a.left < img.right - .5 && img.left < a.right - .5 && a.top < img.bottom - .5 && img.top < a.bottom - .5;
  return [...document.querySelectorAll('.tools, .cbar, [data-testid=chip], [data-testid=blocked-notice]')]
    .filter((e) => hit(r(e)) && !(vp.dataset.stack && e.matches('.vp-img [data-testid=chip]'))).map((e) => e.className);
}"""

# The drawn picture in one pane: the first run of columns and rows that are not stage background.
PICTURE = """() => { const c = document.querySelector('[data-testid=viewport] canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
  const bg = (i) => Math.abs(d[i] - 5) < 3 && Math.abs(d[i+1] - 8) < 3 && Math.abs(d[i+2] - 11) < 3;
  const cols = []; for (let x = 0; x < W; x++) { let n = 0; for (let y = 0; y < H; y += 2) if (!bg((y * W + x) * 4)) n++; cols.push(n > 20); }
  const rows = []; for (let y = 0; y < H; y++) { let n = 0; for (let x = 0; x < W; x += 2) if (!bg((y * W + x) * 4)) n++; rows.push(n > 20); }
  const run = (a) => { const s = a.indexOf(true); let e = s; while (e < a.length && a[e]) e++; return (e - s) / devicePixelRatio; };
  return [run(cols), run(rows)]; }"""

LABEL_GAPS = """() => { const l = [...document.querySelectorAll('.tk.lab')].map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left);
  const t = document.querySelector('.time').getBoundingClientRect(); const bad = [];
  l.forEach((r, i) => { if (i && r.left < l[i - 1].right + 2) bad.push('labels touch at ' + Math.round(r.left)); if (r.left < t.left || r.right > t.right || r.bottom > t.bottom + .5) bad.push('label outside the timeline'); });
  return bad; }"""


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        errors: list[str] = []

        async def page(query, w=1440, h=900, touch=False):
            ctx = await browser.new_context(viewport={"width": w, "height": h}, has_touch=touch)
            pg = await ctx.new_page()
            pg.on("pageerror", lambda x: errors.append(str(x)))
            await pg.goto(BASE + query)
            await pg.wait_for_selector(".app[data-fresh=true]", timeout=30000)
            await pg.wait_for_timeout(250)
            return pg

        button = lambda pg, name: pg.get_by_role("button", name=name, exact=True)
        area = lambda s: s[0] * s[1]

        async def side_by_side(pg, w):
            if w < 1100:
                await pg.get_by_test_id("details-toggle").click()
            await button(pg, "Side by side").click()
            if w < 1100:
                await button(pg, "Close inspector").click()
            await pg.wait_for_timeout(450)

        # ───────── 1. nothing lies on the picture ─────────
        for w, h in SIZES:
            bad = []
            for name, q in (("observe", HOLDOUT), ("swipe", HOLDOUT + "&mode=compare"), ("side", HOLDOUT + "&mode=compare"), ("error", HOLDOUT + "&mode=error"), ("unavailable", HOLDOUT + "&mode=winds")):
                pg = await page(q, w, h)
                if name == "side":
                    await side_by_side(pg, w)
                got = await pg.evaluate(ON_PICTURE)
                if got:
                    bad.append(f"{name}: {got}")
                if await pg.evaluate("document.documentElement.scrollWidth > innerWidth"):
                    bad.append(f"{name}: horizontal overflow")
                await pg.context.close()
            check(f"{w}×{h}: no toolbar, colour bar, label or notice lies on the picture", not bad, "; ".join(bad)[:300])

        # ───────── 2. the unavailable-mode notice ─────────
        pg = await page(HOLDOUT)
        plain = await pg.evaluate(PICTURE)
        await pg.get_by_test_id("mode-winds").click(force=True); await pg.wait_for_timeout(300)  # aria-disabled, but selectable: that is how it explains itself
        check("an unavailable mode takes nothing from the picture", await pg.evaluate(PICTURE) == plain)
        notice = pg.get_by_test_id("blocked-notice")
        await notice.focus(); await pg.keyboard.press("Enter")
        check("its reason opens from the keyboard", "Not built yet" in await pg.locator(".blocked-pop").inner_text())
        check("the unavailable mark is on the icon, not between the labels", await pg.evaluate("""[...document.querySelectorAll('.rail .off')].every((m) => {
          const a = m.getBoundingClientRect(), b = m.closest('button').getBoundingClientRect(), l = m.closest('button').querySelector('.lbl').getBoundingClientRect();
          return a.left >= b.left && a.right <= b.right && a.bottom <= l.top + .5; })"""))
        await pg.get_by_test_id("mode-sigma").hover(); await pg.wait_for_timeout(700)
        tip = pg.locator("#tip-sigma")
        check("hovering an unavailable mode explains why", await tip.is_visible() and "variance head" in await tip.inner_text())
        await pg.context.close()

        # ───────── 3. side by side uses the shape of the stage ─────────
        for w, h, stacked in ((1440, 900, False), (1920, 1080, False), (1100, 800, True), (820, 1180, True), (390, 844, True)):
            pg = await page(HOLDOUT + "&mode=compare", w, h)
            await side_by_side(pg, w)
            got = await pg.get_by_test_id("viewport").get_attribute("data-stack") is not None
            labels = await pg.evaluate("""() => { const c = document.querySelector('canvas').getBoundingClientRect();
              return [...document.querySelectorAll('[data-testid=chip]')].map((e) => { const r = e.getBoundingClientRect(); return [r.left - c.left, r.top - c.top, c.width, c.height]; }); }""")
            ok = got == stacked and len(labels) == 2
            if ok and stacked:  # the second label sits above the lower picture
                ok = labels[0][1] < 0 and 0.3 * labels[1][3] < labels[1][1] < 0.6 * labels[1][3]
            check(f"{w}×{h}: side-by-side panes are {'stacked' if stacked else 'next to each other'}, each with its own label", ok, str(labels))
            await pg.context.close()

        # ───────── 4. collapsible inspector ─────────
        pg = await page(HOLDOUT + "&mode=compare")
        toggle = pg.get_by_test_id("insp-collapse")
        check("the inspector is open by default", await toggle.get_attribute("aria-expanded") == "true" and await pg.get_by_test_id("cmp-metrics").is_visible())
        await side_by_side(pg, 1440)
        await pg.evaluate("document.querySelector('.insp-in').scrollTop = 40")
        scroll = await pg.evaluate("document.querySelector('.insp-in').scrollTop")
        before = await pg.evaluate(PICTURE)
        await toggle.focus(); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(450)
        wide = await pg.evaluate(PICTURE)
        check("collapsing it (keyboard) gives each side-by-side picture over 40% more area", area(wide) > 1.4 * area(before), f"{before} -> {wide}")
        check("collapsed: contents hidden, button kept, frame and mode unchanged", not await pg.get_by_test_id("cmp-metrics").is_visible() and await toggle.is_visible()
              and await toggle.get_attribute("aria-expanded") == "false" and await pg.evaluate("[document.querySelector('.app').dataset.frame, document.querySelector('.app').dataset.mode]") == ["5", "compare"])
        await pg.keyboard.press("i"); await pg.wait_for_timeout(450)
        check("expanding restores the panel as it was, and the untouched picture refits", await pg.get_by_test_id("viewport").get_attribute("data-arrangement") == "side"
              and await pg.evaluate("document.querySelector('.insp-in').scrollTop") == scroll and await pg.evaluate(PICTURE) == before)
        for _ in range(3):
            await button(pg, "Zoom in").click()
        zoomed = await pg.evaluate(PICTURE)
        await toggle.click(); await pg.wait_for_timeout(450)
        collapsed = await pg.evaluate(PICTURE)
        await toggle.click(); await pg.wait_for_timeout(450)
        check("a zoomed picture keeps its zoom through collapse and reopen", await pg.evaluate(PICTURE) == zoomed, f"{zoomed} -> {collapsed}")
        await pg.context.close()

        # ───────── 5. timeline ─────────
        bad = []
        for w, h in SIZES:
            for q in (HOLDOUT, LONG, LONG.replace("f=21", "f=0"), LONG.replace("f=21", "f=48")):
                pg = await page(q, w, h)
                got = await pg.evaluate(LABEL_GAPS)
                if got:
                    bad.append(f"{w} {q[-4:]}: {got[:2]}")
                await pg.context.close()
        check("time labels never touch or leave the timeline, 15 and 49 frames, 360 to 1920 px", not bad, "; ".join(bad)[:300])

        pg = await page(LONG, 390, 844)
        check("a long run on a phone uses packed markers, one per frame", await pg.get_by_test_id("track").get_attribute("data-density") == "packed"
              and await pg.locator("[data-testid=tick-obs], [data-testid=tick-syn]").count() == 49)
        await pg.context.close()

        pg = await page(LONG)
        track = pg.get_by_test_id("track")
        box = await track.bounding_box()
        await pg.mouse.move(box["x"] + box["width"] * 10 / 48, box["y"] + box["height"] / 2)
        tip = await pg.get_by_test_id("tl-preview").inner_text()
        check("hovering the timeline previews that frame without selecting it", "11/49" in tip and "02:30Z" in tip and await pg.evaluate("document.querySelector('.app').dataset.frame") == "21", tip)
        await pg.mouse.move(box["x"], box["y"] + box["height"] / 2)
        r = await pg.get_by_test_id("tl-preview").bounding_box()
        check("the preview stays on screen at the ends", r["x"] >= 0 and r["x"] + r["width"] <= 1440, str(r))
        await pg.mouse.move(5, 5)
        check("the preview goes when the pointer leaves", await pg.get_by_test_id("tl-preview").count() == 0)
        await track.focus()
        await pg.keyboard.press("PageUp"); await pg.wait_for_timeout(200)
        up = await pg.evaluate("document.querySelector('.app').dataset.frame")
        await pg.keyboard.press("PageDown"); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(200)
        check("Page keys move an hour, arrows one frame", up == "25" and await pg.evaluate("document.querySelector('.app').dataset.frame") == "22", up)
        await pg.context.close()

        # ───────── 6. touch sizes on a phone ─────────
        for w, h in ((360, 740), (390, 844)):
            pg = await page(HOLDOUT + "&mode=error", w, h, touch=True)
            small = await pg.evaluate("""[...document.querySelectorAll('.rail button, .tools button, .time button, [data-testid=track]')].map((e) => [e, e.getBoundingClientRect()])
              .filter(([, r]) => r.width && (r.width < 43.5 || r.height < 43.5)).map(([e, r]) => (e.getAttribute('aria-label') || e.innerText) + ' ' + Math.round(r.width) + '×' + Math.round(r.height))""")
            check(f"{w}×{h}: rail, stage tools, playback and timeline targets are at least 44 px", not small, "; ".join(small)[:300])
            await pg.context.close()

        check("no uncaught page errors", not errors, "; ".join(errors)[:300])
        await browser.close()

    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    asyncio.run(main())
