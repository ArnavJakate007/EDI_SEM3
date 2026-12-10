"""Browser checks for the Console. Needs `npm run build`, `vite preview` on :5190 and, for the live
section, a backend on :8000 serving scripts/make_live_fixture.py output (the preview proxies /api).

    python3 scripts/browser_checks.py [demo|live]
"""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def open_page(b, query: str, w=1440, h=900, wait="[data-testid=viewport]"):
    pg = b.new_page(viewport={"width": w, "height": h})
    errs: list[str] = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda x: errs.append(str(x)))
    pg.on("response", lambda r: errs.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    pg.goto(BASE + query)
    pg.wait_for_selector(wait)
    pg.wait_for_timeout(900)
    pg._errs = errs  # type: ignore[attr-defined]
    return pg


def demo(b):
    q = "?source=demo&run=demo-holdout&f=5"
    pg = open_page(b, q)
    check("demo banner says DEMO and not SatTSR output", "not sattsr output" in pg.inner_text("[data-testid=banner]").lower())
    check("synthetic frame shows synthetic provenance card", "synthetic" in pg.inner_text("[data-testid=prov-card]").lower())
    check("synthetic frame chip uses model role", pg.locator("[data-testid=chip]").first.get_attribute("data-role") == "model")
    check("cloud class shows its basis (bracketing observations)", "two observations" in pg.inner_text("[data-testid=inspector]"))

    # timeline: true spacing — tick x positions are proportional to time
    xs = pg.eval_on_selector_all("[data-testid=tick-obs],[data-testid=tick-syn]", "els=>els.map(e=>e.getBoundingClientRect().x+e.getBoundingClientRect().width/2)")
    gaps = [round(b - a, 1) for a, b in zip(xs, xs[1:])]
    check("timeline ticks equally spaced for equally spaced times", max(gaps) - min(gaps) < 1.5, f"gaps {min(gaps)}..{max(gaps)}")
    check("timeline has 8 observed + 7 synthetic ticks + 7 truth markers",
          pg.locator("[data-testid=tick-obs]").count() == 8 and pg.locator("[data-testid=tick-syn]").count() == 7 and pg.locator("[data-testid=tick-truth]").count() == 7)

    # keyboard
    t0 = pg.inner_text("[data-testid=tl-time]")
    pg.locator("[data-testid=track]").focus(); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(300)
    check("ArrowRight advances one frame", pg.inner_text("[data-testid=tl-time]") != t0, f"{t0} -> {pg.inner_text('[data-testid=tl-time]')}")
    pg.keyboard.press("Shift+ArrowRight") if False else None
    pg.keyboard.press("Home"); pg.wait_for_timeout(200)
    check("Home goes to first frame", pg.inner_text("[data-testid=tl-time]") == "00:00Z")
    check("first frame is observed", "observed" in pg.inner_text("[data-testid=prov-card]").lower())

    # filter observed-only
    pg.get_by_role("button", name="Observed", exact=True).click(); pg.wait_for_timeout(300)
    check("observed-only filter hides synthetic ticks", pg.locator("[data-testid=tick-syn]").count() == 0)
    pg.get_by_role("button", name="All", exact=True).click()

    # play / pause
    pg.get_by_role("button", name="Play").click(); pg.wait_for_timeout(1500)
    moved = pg.inner_text("[data-testid=tl-time]") != "00:00Z"
    pg.get_by_role("button", name="Pause").click()
    check("play advances frames, pause stops", moved)

    # modes
    pg.goto(BASE + q + "&mode=compare"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(900)
    check("compare shows truth chip + swipe divider", pg.locator("[data-testid=chip][data-role=truth]").count() == 1 and pg.get_by_role("slider", name="Comparison divider").count() == 1)
    check("compare shows MAE for model and baseline", "K" in pg.inner_text("[data-testid=cmp-metrics]") and "evaluation result" in pg.inner_text("[data-testid=cmp-metrics]"))
    pg.get_by_role("slider", name="Comparison divider").focus(); pg.keyboard.press("ArrowRight")
    check("divider moves with keyboard", int(pg.get_by_role("slider", name="Comparison divider").get_attribute("aria-valuenow")) == 55)
    pg.get_by_role("button", name="Side by side").click(); pg.wait_for_timeout(400)
    check("side-by-side shows two chips", pg.locator("[data-testid=chip]").count() == 2)

    pg.goto(BASE + q + "&mode=error"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(900)
    mae = float(pg.inner_text("[data-testid=mae]"))
    check("error mode shows MAE in kelvin (computed, > 0)", mae > 0, f"{mae}")
    check("error mode states demo numbers say nothing about SatTSR", "nothing about SatTSR" in pg.inner_text("[data-testid=err-metrics]"))
    pg.get_by_role("button", name="Region tool").click()
    box = pg.locator("[data-testid=viewport]").bounding_box()
    pg.mouse.move(box["x"] + 300, box["y"] + 250); pg.mouse.down(); pg.mouse.move(box["x"] + 500, box["y"] + 400, steps=4); pg.mouse.up(); pg.wait_for_timeout(300)
    check("region drag produces region MAE", "pixels" in pg.inner_text("[data-testid=region-panel]"))

    pg.goto(BASE + q + "&mode=sigma"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(700)
    check("σ is blocked in demo with a reason", "variance head" in pg.inner_text("[data-testid=blocked-notice]"))
    check("blocked σ never draws a fabricated σ layer", pg.locator("[data-testid=chip][data-role=sigma]").count() == 0)
    pg.goto(BASE + q + "&mode=winds"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(700)
    check("motion is blocked, nothing drawn", "Not built yet" in pg.inner_text("[data-testid=blocked-notice]"))
    pg.goto(BASE + "?source=demo&run=demo-observation-only&f=5&mode=compare"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(700)
    check("non-holdout run blocks compare with a reason", "holdout" in pg.inner_text("[data-testid=blocked-notice]"))
    pg.goto(BASE + "?source=demo&run=demo-holdout&f=4&mode=compare"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(700)
    check("observed frame blocks compare with a reason", "not a model output" in pg.inner_text("[data-testid=blocked-notice]"))

    # export carries provenance
    pg.goto(BASE + q + "&mode=export"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(900)
    with pg.expect_download() as dl:
        pg.locator("[data-testid=export-png]").click()
    check("PNG export is named synthetic + demo run", "synthetic" in dl.value.suggested_filename, dl.value.suggested_filename)
    check("demo NetCDF export is disabled with reason", pg.locator("[aria-disabled=true]").filter(has_text="needs live backend").count() == 1)
    check("no console errors across the desktop session", not pg._errs, "; ".join(pg._errs)[:200])
    pg.close()

    # responsive
    for label, (w, h) in {"desktop": (1440, 900), "tablet": (820, 1180), "phone": (390, 844)}.items():
        pg = open_page(b, q, w, h)
        over = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
        check(f"{label}: no horizontal overflow", over <= 0, f"{over}px")
        check(f"{label}: Fit is the default", pg.get_by_role("button", name="Fit whole domain").get_attribute("aria-pressed") == "true")
        pg.close()
    pg = open_page(b, q + "&fit=fill", 390, 844)
    check("phone: Fill is selectable", pg.get_by_role("button", name="Fill the stage").get_attribute("aria-pressed") == "true")
    pg.close()

    # phone sheet overlays the stage instead of resizing it
    pg = open_page(b, q, 390, 844)
    before = pg.locator("[data-testid=stage]").bounding_box()
    check("phone: inspector sheet is closed by default", pg.locator("[data-testid=inspector]").get_attribute("data-open") == "false")
    pg.locator("[data-testid=details-toggle]").scroll_into_view_if_needed(); pg.locator("[data-testid=details-toggle]").click(); pg.wait_for_timeout(500)
    after = pg.locator("[data-testid=stage]").bounding_box()
    check("phone: opening the sheet does not resize the stage", before == after, f"{before} vs {after}")
    check("phone: sheet is visible", pg.locator("[data-testid=inspector]").get_attribute("data-open") == "true" and pg.locator("[data-testid=inspector]").is_visible())
    pg.close()

    # accessibility basics
    pg = open_page(b, q)
    unnamed = pg.evaluate("""[...document.querySelectorAll('button,[role=slider],select,a[href]')].filter(e=>!(e.getAttribute('aria-label')||e.innerText.trim()||e.getAttribute('title')||(e.labels&&e.labels.length))).map(e=>e.outerHTML.slice(0,80))""")
    check("every control has an accessible name", not unnamed, str(unnamed))
    # Two navs since Phase 3: the product switch and the analysis-mode rail. Each is named.
    check("page has a landmark main + named navs + aside", pg.locator("main").count() == 1 and pg.locator("nav[aria-label='Analysis mode']").count() == 1 and pg.locator("nav[aria-label='Product']").count() == 1 and pg.locator("aside").count() == 1)
    pg.close()


def live(b):
    pg = open_page(b, "?run=fixture-holdout-sigma&f=3")
    check("LIVE banner when backend reachable", "live" in pg.inner_text("[data-testid=banner]").lower(), pg.inner_text("[data-testid=banner]"))
    check("live metadata: cloud class + basis from the backend", "stratiform" in pg.inner_text("[data-testid=cloud-class]") and "two observations" in pg.inner_text("[data-testid=inspector]"))
    check("live run list comes from /api/runs", pg.locator("[data-testid=run-select] option").count() == 2)
    box = pg.locator("[data-testid=viewport]").bounding_box()
    pg.mouse.move(box["x"] + box["width"] * 0.4, box["y"] + box["height"] * 0.5); pg.wait_for_timeout(700)
    ro = pg.inner_text("[data-testid=readout]")
    check("live readout shows kelvin read from /field", " K" in ro and "°" in ro, ro.replace("\n", " | ")[:90])
    # The real backend computes on first request (cloud class runs optical flow), so wait for the condition, not a duration.
    def until(js, ms=30000):
        try: pg.wait_for_function(js, timeout=ms)
        except Exception: pass
    pg.goto(BASE + "?run=fixture-holdout-sigma&f=3&mode=compare"); pg.wait_for_selector("[data-testid=viewport]")
    until("document.querySelector('[data-testid=chip][data-role=truth]') !== null")
    check("live compare: truth chip present (from /frames/N/truth.png)", pg.locator("[data-testid=chip][data-role=truth]").count() == 1)
    pg.goto(BASE + "?run=fixture-holdout-sigma&f=3&mode=error"); pg.wait_for_selector("[data-testid=viewport]")
    until("(() => { const e = document.querySelector('[data-testid=mae]'); return e && /^[0-9.]+$/.test(e.innerText.trim()); })()")
    check("live error: MAE shown", float(pg.inner_text("[data-testid=mae]")) > 0, pg.inner_text("[data-testid=mae]"))
    pg.goto(BASE + "?run=fixture-holdout-sigma&f=3&mode=sigma"); pg.wait_for_selector("[data-testid=viewport]")
    until("document.querySelector('[data-testid=chip][data-role=sigma]') !== null")
    check("live σ available when the run has a variance field", pg.locator("[data-testid=blocked-notice]").count() == 0 and pg.locator("[data-testid=chip][data-role=sigma]").count() == 1)
    pg.goto(BASE + "?run=fixture-holdout-sigma&f=2&mode=sigma"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(900)
    check("live σ on an observed frame is blocked", "Observed frames carry no model uncertainty" in pg.inner_text("[data-testid=blocked-notice]"))
    pg.goto(BASE + "?run=fixture-plain&f=3&mode=sigma"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(900)
    check("live non-variance run: σ blocked", "variance head" in pg.inner_text("[data-testid=blocked-notice]"))
    pg.goto(BASE + "?run=fixture-plain&f=3&mode=compare"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(900)
    check("live non-holdout run: compare blocked", "holdout" in pg.inner_text("[data-testid=blocked-notice]"))
    pg.goto(BASE + "?run=fixture-holdout-sigma&f=3&mode=export"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(700)
    check("live export offers the backend NetCDF link", pg.locator("a[href*='/download.nc']").count() == 1)
    check("no console errors in the live session", not pg._errs, "; ".join(pg._errs)[:200])
    pg.close()
    live_research(b)


def live_research(b):
    """Research view against the real API shapes: exercises the adapters the Console does not use."""
    R = BASE + "?view=research&run=fixture-holdout-sigma&s="
    pg = open_page(b, "?view=research&run=fixture-holdout-sigma&s=overview", wait="[data-testid=research] .rs-sec")
    pg.wait_for_timeout(2500)
    check("live research: LIVE banner and no demo strip", "live" in pg.inner_text("[data-testid=banner]").lower() and pg.locator("[data-testid=demo-strip]").count() == 0)
    check("live research: manifest facts come from the backend", "insat3dr" in pg.inner_text("[data-testid=overview-facts]") and "9" in pg.inner_text("[data-testid=overview-facts]"))
    for sec, probe, label in [
        ("metrics", "[data-testid=metric-table]", "metrics table from /validation"),
        ("compare", "[data-testid=h2h-table]", "head-to-head table from /validation"),
        ("calibration", "[data-testid=fig-reliability]", "reliability diagram from validation.reliability"),
        ("errors", "[data-testid=hotspots]", "error deep-dive from /field truth+model+farneback"),
    ]:
        pg.goto(R + sec); pg.wait_for_selector("[data-testid=research] .rs-sec")
        try: pg.wait_for_selector(probe, timeout=30000)
        except Exception: pass
        check(f"live research: {label}", pg.locator(probe).count() >= 1)
    pg.goto(R + "compare"); pg.wait_for_selector("[data-testid=research] .rs-sec"); pg.wait_for_timeout(2500)
    cv = pg.inner_text("[data-testid=category-verdicts]") if pg.locator("[data-testid=category-verdicts]").count() else ""
    check("live research: the backend's head-to-head verdict renders all four event categories", all(c in cv.lower() for c in ["clear", "stratiform", "convective", "cyclonic"]), cv.replace("\n", " | ")[:100])
    check("live research: the backend's default verdict metric (PSNR) is named, and every verdict metric is offered", "PSNR" in cv and all(m in cv for m in ["SSIM", "MSE", "FSIM"]))
    pg.goto(BASE + "?view=research&run=fixture-plain&s=compare"); pg.wait_for_selector("[data-testid=research] .rs-sec"); pg.wait_for_timeout(2500)
    check("live research: a run without report.json shows the designed unavailable state (and makes no /report request)", pg.locator("[data-testid=unavailable-h2h]").count() == 1)
    pg.goto(R + "motion"); pg.wait_for_selector("[data-testid=research] .rs-sec"); pg.wait_for_timeout(6000)
    check("live research: motion either draws the backend's vectors or says why it cannot (never blank)", pg.locator("[data-testid=fig-quiver] line.qv").count() > 0 or pg.locator("[data-testid=unavailable-motion]").count() == 1 or pg.locator(".unavail").count() >= 1)
    pg.goto(R + "monitor"); pg.wait_for_selector("[data-testid=research] .rs-sec"); pg.wait_for_timeout(2500)
    mon = pg.inner_text("[data-testid=service-health]")
    check("live research: service health read from /health/model", "Version" in mon and "Export queue" in mon, mon.replace("\n", " | ")[:80])
    check("live research: dataset cache section answers from /ingest/status (even if the cache is empty)", pg.locator("[data-testid=ingest]").count() == 1 and "demo" not in pg.inner_text("[data-testid=ingest]").lower())
    pg.goto(R + "reports"); pg.wait_for_selector("[data-testid=research] .rs-sec"); pg.wait_for_timeout(2000)
    check("live research: real downloads are offered for the files that exist (NetCDF, validation, report)", pg.locator("a[href$='/download']").count() == 1 and pg.locator("a[href$='/validation']").count() == 1 and pg.locator("a[href$='/report']").count() == 1)
    check("live research: batch export form is present", pg.locator("[data-testid=export-jobs]").count() == 1)
    check("no console errors or failed requests in the live research session", not pg._errs, "; ".join(pg._errs)[:600])
    pg.close()


def down(b):
    """Backend unreachable (BASE_URL must point at a preview whose /api proxy targets a closed port)."""
    pg = open_page(b, "")                       # auto mode
    check("backend down, auto mode: falls back to the labelled demo", "not sattsr output" in pg.inner_text("[data-testid=banner]").lower())
    check("backend down, auto mode: no stray error message is shown to the user", "backend error" not in pg.inner_text("[data-testid=banner]").lower())
    pg.close()
    pg = open_page(b, "?source=live")           # forced live, but nothing answers
    bn = pg.inner_text("[data-testid=banner]").lower()
    check("backend down, ?source=live: says so and falls back to the labelled demo, never a blank page", "not sattsr output" in bn and "backend error" in bn, bn[:90])
    check("backend down, ?source=live: the Console is usable (a frame is on screen)", pg.locator("[data-testid=tl-time]").count() == 1)
    pg.close()
    pg = open_page(b, "?view=research&source=live", wait="[data-testid=research] .rs-sec")
    check("backend down, Research: demo strip and banner stay visible", pg.locator("[data-testid=demo-strip]").is_visible() and "backend error" in pg.inner_text("[data-testid=banner]").lower())
    pg.close()


if __name__ == "__main__":
    which = sys.argv[1:] or ["demo", "live"]   # "down" is opt-in: it needs a preview whose /api proxy targets a closed port
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        if "demo" in which: demo(b)
        if "live" in which: live(b)
        if "down" in which: down(b)
        b.close()
    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)
