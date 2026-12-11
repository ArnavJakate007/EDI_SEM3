"""Request timeouts, backend health, partly failed comparisons and Research's connection status.

Needs a build served on :5190 (or BASE_URL). No backend: mock_backend.py answers /api inside the browser, so this
checks the frontend's handling only and is not a validation of any real backend. The timeout checks build a second
copy of the app with a 2 s limit into a temporary folder (needs node on PATH) and serve it from inside the browser.

    python3 scripts/reliability_checks.py
"""
import asyncio
import mimetypes
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.async_api import async_playwright
from mock_backend import Mock, grey_of

ROOT = Path(__file__).resolve().parent.parent
BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
SHORT = "http://sattsr.test/"
LIVE = "?source=live&grid=0"
results: list[tuple[str, bool]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""), flush=True)


# The grey level at the middle of the left and right halves of the stage (the mock encodes the frame index in it; a
# pane with nothing loaded is much darker than any frame), plus what the stage and inspector say.
PANES = """() => {
  const vp = document.querySelector('[data-testid=viewport]'), c = vp.querySelector('canvas'), ctx = c.getContext('2d');
  const at = (fx) => ctx.getImageData(Math.floor(c.width * fx), Math.floor(c.height * .4), 1, 1).data[0];
  const st = document.querySelector('[data-testid=stage-status]'), m = document.querySelector('[data-testid=cmp-metrics]');
  return { frame: Number(document.querySelector('.app').dataset.frame), left: at(.25), right: at(.75), status: st ? st.dataset.kind : null,
           lost: [...document.querySelectorAll('[data-testid=pane-error]')].map(x => x.dataset.layer),
           chips: document.querySelectorAll('[data-testid=chip]').length,
           stats: m ? [...m.querySelectorAll('.stat b')].map(x => x.textContent) : [],
           banner: document.querySelector('[data-testid=banner]').dataset.kind };
}"""

# Every status the banner passes through, so that a LIVE that flickered away is caught.
WATCH = """() => { window.__kinds = []; const read = () => { const b = document.querySelector('[data-testid=banner]'); if (b) window.__kinds.push(b.dataset.kind); };
  new MutationObserver(read).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-kind'], childList: true }); read(); }"""


def blank(grey: int) -> bool:
    return grey < 16


def shows(grey: int, index: int) -> bool:
    return abs(grey - grey_of(index)) <= 1


def count(mock: Mock, suffix: str, since: int = 0) -> int:
    return sum(1 for _, path in mock.log[since:] if path.endswith(suffix))


def build_short_timeout(out: str) -> None:
    env = {**os.environ, "VITE_REQUEST_TIMEOUT_MS": "2000"}
    subprocess.run(f'npx vite build --outDir "{out}" --emptyOutDir', cwd=ROOT, env=env, shell=True, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


async def main():
    short = tempfile.mkdtemp(prefix="sattsr-short-timeout-")
    build_short_timeout(short)

    async def static(route):
        name = route.request.url[len(SHORT):].split("?")[0] or "index.html"
        file = Path(short) / name
        if not file.is_file():
            return await route.fulfill(status=404, body="")
        kind = "text/javascript" if file.suffix == ".js" else mimetypes.guess_type(file.name)[0] or "application/octet-stream"
        await route.fulfill(status=200, content_type=kind, body=file.read_bytes())

    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        errors: list[str] = []

        async def page(query, mock=None, w=1440, h=900, base=BASE, ready="[data-testid=viewport]"):
            ctx = await browser.new_context(viewport={"width": w, "height": h})
            pg = await ctx.new_page()
            pg.on("pageerror", lambda x: errors.append(str(x)))
            if base == SHORT:
                await pg.route(SHORT + "**", static)
            if mock:
                await mock.install(pg, base)  # registered last, so /api goes to the mock
            await pg.goto(base + query)
            await pg.wait_for_selector(ready, timeout=30000)
            return pg

        async def settled(pg, ms=20000):
            await pg.wait_for_function("document.querySelector('.app').dataset.fresh === 'true'", timeout=ms)
            await pg.wait_for_timeout(150)

        async def until(pg, js, ms=20000):
            await pg.wait_for_function(js, timeout=ms)

        banner_is = lambda kind: f"document.querySelector('[data-testid=banner]')?.dataset.kind === '{kind}'"
        stage_is = lambda kind: f"document.querySelector('[data-testid=stage-status][data-kind={kind}]') !== null"
        panes = lambda pg: pg.evaluate(PANES)
        button = lambda pg, name: pg.get_by_role("button", name=name, exact=True)

        # ───────── 1. request timeouts (2 s build) ─────────
        mock = Mock()
        mock.hang_paths = {"frames/3.png"}
        pg = await page(LIVE + "&f=2", mock, base=SHORT)
        await settled(pg)
        await pg.evaluate(WATCH)
        await button(pg, "Next frame").click()
        await pg.wait_for_timeout(1200)
        check("a slow frame is still loading before the limit", await pg.evaluate(stage_is("stale")))
        await until(pg, stage_is("failed"), 6000)
        text = await pg.get_by_test_id("stage-status").inner_text()
        check("at the limit the frame fails, saying it timed out and after how long", "timed out: no answer within 2 s" in text, text.replace("\n", " | "))
        await pg.wait_for_timeout(4000)
        check("one timed-out request leaves the backend LIVE", set(await pg.evaluate("window.__kinds")) == {"live"}, str(set(await pg.evaluate("window.__kinds"))))
        mock.hang_paths = set()
        before = len(mock.log)
        await pg.get_by_test_id("stage-retry").click()
        await settled(pg)
        s = await panes(pg)
        check("retry after a timeout asks again and loads the frame", s["frame"] == 3 and shows(s["left"], 3) and count(mock, "frames/3.png", before) == 1, str(s))
        mock.release.set()
        await pg.context.close()

        mock = Mock()
        mock.hang_paths = {"frames/3/field/truth"}
        pg = await page(LIVE + "&f=3&mode=error&insp=1", mock, base=SHORT, ready=".app")
        cancelled: list[str] = []
        pg.on("requestfailed", lambda r: cancelled.append(r.url))
        await until(pg, stage_is("failed"), 8000)
        await pg.wait_for_timeout(300)
        check("a timed-out request is cancelled, not left running", any(u.endswith("frames/3/field/truth") for u in cancelled), str(cancelled[-3:]))
        mock.release.set()
        await pg.context.close()

        mock = Mock()
        mock.hang_paths = {"runs/mock-run"}
        pg = await page("?source=live", mock, base=SHORT, ready="[data-testid=recovery]")
        card = await pg.get_by_test_id("recovery").inner_text()
        check("a run that times out is described as slow, not as an outage",
              "did not load in time" in card and "not an outage" in card and await pg.get_by_test_id("recovery").get_attribute("data-connection") == "false" and await pg.get_by_test_id("banner").count() == 0,
              card.replace("\n", " | ")[:200])
        mock.hang_paths = set()
        await pg.get_by_test_id("recovery-retry").click()
        await pg.wait_for_selector("[data-testid=viewport]")
        await settled(pg)
        check("retry after a run timeout recovers", await pg.evaluate(banner_is("live")))
        mock.release.set()
        await pg.context.close()

        mock = Mock()
        mock.hang_paths, mock.health_fail = {"runs/mock-run"}, 10**6
        pg = await page("?source=live", mock, base=SHORT, ready="[data-testid=recovery]")
        check("a timeout with health checks failing too is reported as the backend not responding",
              await pg.get_by_test_id("recovery").get_attribute("data-connection") == "true" and "not responding" in (await pg.get_by_test_id("banner").inner_text()).lower())
        mock.release.set()
        await pg.context.close()

        # ───────── 2. backend health ─────────
        mock = Mock()
        pg = await page(LIVE + "&f=1", mock)
        await settled(pg)
        await pg.evaluate(WATCH)
        mock.health_fail, start = 1, len(mock.log)
        await pg.wait_for_timeout(14000)
        seen = set(await pg.evaluate("window.__kinds"))
        check("one failed health check does not change LIVE", seen == {"live"} and mock.health_fail == 0, f"{seen}, {count(mock, 'health', start)} checks")
        check("a failed check is followed by one confirming check", count(mock, "health", start) == 2, f"{count(mock, 'health', start)} checks")
        mock.health_fail = 10**6
        await until(pg, banner_is("down"))
        text = (await pg.get_by_test_id("banner").inner_text()).lower()
        check("two consecutive failed checks show the backend as not responding", "not responding" in text and "live" not in text, text)
        mock.health_fail = 0
        await until(pg, banner_is("live"), 10000)
        check("LIVE returns once a check succeeds", True)
        start = len(mock.log)
        await pg.wait_for_timeout(25000)
        check("an idle, healthy page checks about every ten seconds", 1 <= count(mock, "health", start) <= 3, f"{count(mock, 'health', start)} checks in 25 s")

        mock.fail_paths = {f"frames/{i}.png" for i in range(2, 9)}
        await pg.evaluate("window.__kinds.length = 0")
        start = len(mock.log)
        for _ in range(7):
            await button(pg, "Next frame").click()
            await pg.wait_for_timeout(150)
        await until(pg, stage_is("failed"))
        await pg.wait_for_timeout(4000)
        check("failing frames are reported on the stage while the backend stays LIVE", "down" not in await pg.evaluate("window.__kinds") and await pg.evaluate(banner_is("live")))
        text = (await pg.get_by_test_id("banner").inner_text()).lower()
        check("the LIVE badge claims reachability only", "reachable" in text, text)
        check("a burst of failed frames does not become a burst of health checks", count(mock, "health", start) <= 3, f"{count(mock, 'health', start)} checks for 7 failed frames")
        await pg.context.close()

        mock = Mock()
        mock.drop_at = "runs/mock-run"
        pg = await page("?source=live", mock, ready="[data-testid=recovery]")
        mock.drop_at, mock.down = None, False
        await pg.wait_for_selector("[data-testid=recovery-back]", timeout=12000)
        check("the recovery screen says when the backend is answering again, and drops the warning", await pg.get_by_test_id("banner").count() == 0)
        await pg.context.close()

        # ───────── 3. partly failed comparisons ─────────
        def broken(*layers, index=3):
            kinds = {"truth": "truth", "model": "model", "baseline": "farneback"}
            png = lambda k: f"frames/{index}.png" if k == "model" else f"frames/{index}/{k}.png"
            return {path for layer in layers for path in (png(kinds[layer]), f"frames/{index}/field/{kinds[layer]}")}

        async def compare(mock, left=None, right=None, side=True, f=1, w=1440, h=900):
            pg = await page(LIVE + f"&f={f}&mode=compare&insp=1", mock, w=w, h=h)
            await settled(pg)
            if side:
                await button(pg, "Side by side").click()
            for group, name in (("Left layer", left), ("Right layer", right)):
                if name:
                    await pg.get_by_role("group", name=group).get_by_role("button", name=name, exact=True).click()
            await pg.wait_for_timeout(300)
            return pg

        async def step(pg, name="Next frame"):
            await button(pg, name).click()

        async def to_frame3(pg):  # frame 1 -> frame 3, both synthetic, so compare stays available
            await step(pg); await step(pg)
            await pg.wait_for_function("document.querySelector('.app').dataset.frame === '3'")
            await settled(pg)

        mock = Mock()
        mock.fail_paths = broken("baseline")
        pg = await compare(mock, "Model", "Baseline")
        await to_frame3(pg)
        s = await panes(pg)
        check("baseline fails: the model pane keeps this frame's picture", shows(s["left"], 3) and s["status"] is None and s["chips"] == 2, str(s))
        check("baseline fails: its pane is blank and says so, never the previous frame", blank(s["right"]) and s["lost"] == ["baseline"], str(s))
        check("baseline fails: the inspector gives the model's number and says the baseline's is unavailable", s["stats"][0].endswith("K") and "unavailable" in s["stats"][1], str(s["stats"]))
        check("a partly failed comparison leaves the backend LIVE", s["banner"] == "live")
        before = len(mock.log)
        await pg.get_by_test_id("pane-retry").click()
        await pg.wait_for_selector("[data-testid=pane-retry]", timeout=10000)
        s = await panes(pg)
        check("a retry that fails again leaves the other pane as it was", shows(s["left"], 3) and s["lost"] == ["baseline"], str(s))
        mock.fail_paths, mock.png_delay = set(), 1.0
        before = len(mock.log)
        await pg.get_by_test_id("pane-retry").click()
        await pg.wait_for_timeout(250)
        s = await panes(pg)
        notice = await pg.get_by_test_id("pane-error").inner_text()
        check("while retrying, the pane says it is loading and the model stays on screen", "Loading" in notice and shows(s["left"], 3) and s["status"] is None, notice.replace("\n", " "))
        await pg.wait_for_selector("[data-testid=pane-error]", state="detached", timeout=10000)
        await pg.wait_for_timeout(200)
        s = await panes(pg)
        asked = [path for _, path in mock.log[before:] if path != "health"]
        check("a successful retry fills only the failed pane", shows(s["left"], 3) and shows(s["right"], 3) and s["stats"][1].endswith("K") and "unavailable" not in s["stats"][1], str(s))
        check("retry asks for the failed layer and nothing else", len(asked) == 2 and all(any(a.endswith(b) for a in asked) for b in broken("baseline")), str(asked))
        await pg.context.close()

        mock = Mock()
        mock.fail_paths = broken("model")
        pg = await compare(mock, "Model", "Baseline")
        await to_frame3(pg)
        s = await panes(pg)
        check("model fails: the baseline pane is kept and only the model pane is unavailable", blank(s["left"]) and shows(s["right"], 3) and s["lost"] == ["model"], str(s))
        await pg.context.close()

        mock = Mock()
        mock.fail_paths = broken("truth", "baseline")
        pg = await compare(mock, "Truth", "Baseline")
        await to_frame3(pg)
        s = await panes(pg)
        check("two layers fail: each pane has its own notice", sorted(s["lost"]) == ["baseline", "truth"] and blank(s["left"]) and blank(s["right"]), str(s))
        mock.fail_paths = set()
        before = len(mock.log)
        await pg.get_by_role("button", name="Retry Farnebäck flow", exact=True).first.click()
        await pg.wait_for_timeout(800)
        s = await panes(pg)
        asked = [path for _, path in mock.log[before:] if path != "health"]
        check("each pane retries by itself", s["lost"] == ["truth"] and shows(s["right"], 3) and all("farneback" in a for a in asked), f"{s['lost']}, {asked}")
        await pg.context.close()

        mock = Mock()
        mock.fail_paths = broken("truth", "model", "baseline")
        pg = await compare(mock)
        await step(pg); await step(pg)
        await until(pg, stage_is("failed"))
        s = await panes(pg)
        check("when every layer fails the whole frame is failed, as before", s["lost"] == [] and s["chips"] == 0 and blank(s["left"]) and blank(s["right"]), str(s))
        await pg.context.close()

        mock = Mock()
        mock.fail_paths = broken("baseline")
        pg = await compare(mock, "Truth", "Baseline", side=False)
        await to_frame3(pg)
        s = await panes(pg)
        check("swipe: a failed layer does not let the layer underneath show through in its place", shows(s["left"], 3) and blank(s["right"]) and s["lost"] == ["baseline"], str(s))
        mock.fail_paths, mock.png_delay = set(), 1.5
        mock.fail_paths = broken("baseline", index=3)
        await step(pg); await step(pg)
        await pg.wait_for_timeout(300)
        stale = await pg.evaluate("[document.querySelector('[data-testid=viewport]').dataset.stale, document.querySelectorAll('[data-testid=pane-retry]').length]")
        check("no pane retry is offered while a previous frame is still on screen", stale == ["true", 0], str(stale))
        await settled(pg)
        s = await panes(pg)
        check("the next frame shows both layers again", s["frame"] == 5 and shows(s["left"], 5) and shows(s["right"], 5) and s["lost"] == [], str(s))
        mock.fail_paths, mock.png_delay = set(), 0.0
        before = len(mock.log)
        await step(pg, "Previous frame"); await step(pg, "Previous frame")
        await pg.wait_for_function("document.querySelector('.app').dataset.frame === '3'")
        await settled(pg)
        await pg.wait_for_timeout(600)
        s = await panes(pg)
        check("coming back to a partly failed frame asks for the missing layer again", s["lost"] == [] and shows(s["right"], 3) and count(mock, "frames/3/farneback.png", before) == 1, str(s))
        await pg.context.close()

        mock = Mock()
        mock.fail_paths = {"frames/3/field/farneback"}
        pg = await compare(mock, "Model", "Baseline")
        await to_frame3(pg)
        s = await panes(pg)
        check("values fail but the picture loads: both panes show, the number is marked unavailable", shows(s["left"], 3) and shows(s["right"], 3) and s["lost"] == [] and "unavailable" in s["stats"][1], str(s))
        mock.fail_paths = set()
        await pg.get_by_test_id("layer-error").get_by_role("button").click()
        await pg.wait_for_selector("[data-testid=layer-error]", state="detached", timeout=10000)
        s = await panes(pg)
        check("the inspector's retry brings the number back", s["stats"][1].endswith("K") and "unavailable" not in s["stats"][1], str(s["stats"]))
        await pg.context.close()

        mock = Mock()
        mock.fail_paths = broken("baseline")
        pg = await compare(mock, "Model", "Baseline")
        samples = []
        await button(pg, "Play").click()
        for _ in range(60):
            samples.append(await panes(pg))
            await pg.wait_for_timeout(80)
        wrong = [s for s in samples if s["frame"] == 3 and shows(s["left"], 3) and not (blank(s["right"]) and s["lost"] == ["baseline"])]
        passed3 = any(s["frame"] == 3 for s in samples) and any(s["frame"] > 3 for s in samples)
        check("playback runs through a partly failed frame, with that pane marked unavailable", passed3 and not wrong, f"frames {sorted({s['frame'] for s in samples})}, {len(wrong)} wrong samples")
        await pg.context.close()

        FIT = """() => {
          const r = (e) => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right - .5 && b.left < a.right - .5 && a.top < b.bottom - .5 && b.top < a.bottom - .5;
          const vp = document.querySelector('[data-testid=viewport]'), V = r(vp), bad = [];
          const card = vp.querySelector('.vp-lost-card'), btn = card.querySelector('button'), C = r(card), B = r(btn);
          const pane = r(card.parentElement);
          if (C.left < pane.left - .5 || C.right > pane.right + .5) bad.push('card wider than its pane');
          if (C.left < V.left || C.right > V.right + .5 || C.top < V.top || C.bottom > V.bottom + .5) bad.push('card outside the stage');
          for (const o of [vp.querySelector('.tools'), ...vp.querySelectorAll('[data-testid=chip]')]) if (hit(C, r(o))) bad.push('card covers ' + (o.innerText || 'toolbar'));
          const top = document.elementFromPoint((B.left + B.right) / 2, (B.top + B.bottom) / 2);
          if (top !== btn) bad.push('Retry is covered by ' + (top && top.className));
          return bad;
        }"""
        problems = []
        for w, h in ((360, 740), (390, 844), (820, 1180), (1280, 800), (1440, 900)):
            for side in (True, False):
                mock = Mock()
                mock.fail_paths = broken("baseline")
                pg = await compare(mock, "Truth", "Baseline", side=side, w=w, h=h)
                if w < 1100:
                    await button(pg, "Close inspector").click()
                await to_frame3(pg)
                await pg.wait_for_timeout(300)
                bad = await pg.evaluate(FIT)
                if bad:
                    problems.append(f"{w}×{h} {'side' if side else 'swipe'}: {bad}")
                await pg.context.close()
        check("the unavailable notice fits its pane and its Retry is clickable (5 sizes, side and swipe)", not problems, "; ".join(problems)[:400])

        # ───────── timeline controls can all be clicked ─────────
        COVERED = """() => {
          const out = [], now = document.querySelector('.tl-now'), transport = document.querySelector('.transport').getBoundingClientRect();
          for (const b of document.querySelectorAll('.time button')) {
            const r = b.getBoundingClientRect(); if (!r.width) continue;
            const free = [[.5, .5], [.15, .5], [.85, .5], [.5, .2], [.5, .8]].every(([x, y]) => { const t = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return t === b || b.contains(t); });
            if (!free) out.push('covered: ' + (b.getAttribute('aria-label') || b.innerText).trim());
          }
          // sampling points misses a few pixels of overlap, so also require that no two controls intersect
          const boxes = [...document.querySelectorAll('.time button')].map(b => [b, b.getBoundingClientRect()]).filter(([, r]) => r.width);
          boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => {
            if (p.left < q.right - .5 && q.left < p.right - .5 && p.top < q.bottom - .5 && q.top < p.bottom - .5)
              out.push('overlap: ' + [a, b].map(e => (e.getAttribute('aria-label') || e.innerText).trim()).join(' / '));
          }));
          const texts = [...now.children].map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width);
          texts.forEach(([e, r], i) => {
            if (r.right > transport.left + .5 && r.bottom > transport.top && r.top < transport.bottom) out.push('time text runs into the transport: ' + e.innerText);
            if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) out.push('time text squeezed: ' + e.innerText);
          });
          return out;
        }"""
        pg = await page("?source=demo&run=demo-holdout&f=5")
        await settled(pg)
        problems = []
        for w in (320, 390, 699, 700, 820, 1099, 1100, 1180, 1280, 1366, 1439, 1440, 1520, 1599, 1600, 1920):
            await pg.set_viewport_size({"width": w, "height": 800})
            await pg.wait_for_timeout(250)
            bad = await pg.evaluate(COVERED)
            if bad:
                problems.append(f"{w}: {bad}")
        check("every timeline control is uncovered from 320 to 1920 px", not problems, "; ".join(problems)[:400])
        cut = []
        for w in (320, 390, 699, 700, 760, 820, 900, 1099, 1100, 1280, 1920):
            await pg.set_viewport_size({"width": w, "height": 800})
            await pg.wait_for_timeout(150)
            if await pg.evaluate("() => [document.querySelector('.banner'), document.querySelector('.banner .long')].some(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0) || document.querySelector('.banner').getBoundingClientRect().right > innerWidth"):
                cut.append(str(w))
        check("the demo provenance banner is never cut off from 320 to 1920 px", not cut, "cut at " + ", ".join(cut))
        await pg.context.close()

        # ───────── 4. Research's connection status ─────────
        mock = Mock()
        mock.manifest_status = 500
        pg = await page(LIVE + "&view=research", mock, ready="[data-testid=run-error]")
        text = await pg.get_by_test_id("run-error").inner_text()
        badge = (await pg.get_by_test_id("banner").inner_text()).lower()
        check("Research: a failed run request is told apart from an unreachable backend", "one failed request" in text and "reachable" in badge, f"{badge} | {text}")
        await pg.context.close()

        mock = Mock()
        pg = await page(LIVE + "&view=research", mock, ready="[data-testid=research]")
        await pg.evaluate(WATCH)
        check("Research starts LIVE", await pg.evaluate(banner_is("live")))
        mock.health_fail = 1
        await pg.wait_for_timeout(14000)
        check("Research: one failed check keeps LIVE", set(await pg.evaluate("window.__kinds")) == {"live"} and mock.health_fail == 0)
        mock.down = True
        await until(pg, banner_is("down"))
        text = (await pg.get_by_test_id("banner").inner_text()).lower()
        check("Research drops LIVE when the backend stops responding", "not responding" in text and "live" not in text, text)
        await pg.get_by_test_id("nav-console").click()
        await pg.wait_for_selector("[data-testid=recovery], [data-testid=viewport]")
        await pg.wait_for_timeout(500)
        check("the Console, opened next, agrees at once", await pg.evaluate(banner_is("down")))
        mock.down = False
        await pg.get_by_test_id("nav-research").click()
        await pg.wait_for_selector("[data-testid=research]")
        await until(pg, banner_is("live"), 10000)
        check("Research shows LIVE again once the backend answers", True)
        await pg.context.close()

        pg = await page("?source=demo&view=research", ready="[data-testid=research]")
        await pg.wait_for_timeout(500)
        check("Research on demo data is labelled demo and never checks a backend", await pg.evaluate(banner_is("demo")))
        await pg.context.close()

        check("no uncaught page errors", not errors, "; ".join(errors)[:300])
        await browser.close()

    shutil.rmtree(short, ignore_errors=True)
    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    asyncio.run(main())
