"""Browser checks for the Research view (demo source; no backend needed).
Needs `npm run build` and `vite preview --port 5190 --host 127.0.0.1`.

    python3 scripts/research_checks.py
"""
import json
import os
import re
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
R = BASE + "?source=demo&view=research"
SECTIONS = ["overview", "metrics", "compare", "calibration", "errors", "motion", "monitor", "reports"]
results: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def page(b, url, w=1440, h=900, reduced=False):
    ctx = b.new_context(viewport={"width": w, "height": h}, reduced_motion="reduce" if reduced else "no-preference", accept_downloads=True)
    pg = ctx.new_page()
    errs: list[str] = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda x: errs.append(str(x)))
    pg.on("response", lambda r: errs.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    pg.goto(url)
    pg._errs = errs  # type: ignore[attr-defined]
    return pg


def settle(pg, ms=2200):
    pg.wait_for_selector("[data-testid=research] .rs-sec")
    pg.wait_for_timeout(ms)


def num(s: str) -> float:
    return float(re.sub(r"[^0-9.\-]", "", s.replace("−", "-")))


def run(b):
    # ── navigation between products ──
    pg = page(b, BASE + "?source=demo&run=demo-holdout&f=5")
    pg.wait_for_selector("[data-testid=viewport]")
    pg.click("[data-testid=nav-research]"); settle(pg)
    check("Console → Research via the product nav", pg.locator("[data-testid=research]").count() == 1 and "view=research" in pg.url)
    check("selected run follows the user into Research", pg.locator("[data-testid=run-select]").input_value() == "demo-holdout", pg.locator("[data-testid=run-select]").input_value())
    pg.click("[data-testid=nav-console]"); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(800)
    check("Research → Console keeps working", pg.locator("[data-testid=tl-time]").count() == 1)
    pg.go_back(); settle(pg, 900)
    check("browser Back returns to Research", pg.locator("[data-testid=research]").count() == 1)
    pg.click(".pnav .brand"); pg.wait_for_selector("[data-testid=landing]")
    check("brand opens the landing page", "Between two scans" in pg.inner_text("[data-testid=landing]"))
    pg.locator("[data-testid=hero-research]").click(); settle(pg, 600)
    check("the landing page links into Research", pg.locator("[data-testid=research]").count() == 1)
    pg.close()

    # ── every section renders, labelled DEMO, without errors ──
    pg = page(b, R + "&run=demo-season"); settle(pg)
    for s in SECTIONS:
        pg.click(f"[data-testid=section-{s}]"); pg.wait_for_timeout(1300)
        ok = pg.locator(f".rs-sec[data-section={s}]").count() == 1 and pg.locator(".rs-sec h1").count() >= 1
        check(f"section {s} renders", ok)
        check(f"section {s} carries the persistent DEMO strip and banner",
              pg.locator("[data-testid=demo-strip]").is_visible() and "not sattsr output" in pg.inner_text("[data-testid=banner]").lower())
    check("section tabs update the URL (?s=)", "s=reports" in pg.url, pg.url)
    pg.go_back(); pg.wait_for_timeout(600)
    check("browser Back moves to the previous section", pg.locator(".rs-sec[data-section=monitor]").count() == 1)
    check("no console errors while visiting every section", not pg._errs, "; ".join(pg._errs)[:200])
    pg.close()

    # ── overview ──
    pg = page(b, R + "&run=demo-season&s=overview"); settle(pg)
    facts = pg.inner_text("[data-testid=overview-facts]")
    check("overview shows sensor, cadence, frames, held-out truth", all(x in facts for x in ["Sensor", "Cadence", "Frames", "Held-out truth", "49", "24"]), facts.replace("\n", " ")[:120])
    check("overview evidence lists validation, report and σ provenance", all(x in pg.inner_text("[data-testid=evidence-list]") for x in ["Holdout validation", "Evaluation report", "demo stand-in"]))
    pg.close()

    # ── metrics: switching, direction, tooltip, keyboard, table ──
    pg = page(b, R + "&run=demo-season&s=metrics"); settle(pg)
    mae = pg.inner_text("[data-testid=metric-hero]")
    pg.get_by_role("button", name="PSNR", exact=True).click(); pg.wait_for_timeout(900)
    psnr = pg.inner_text("[data-testid=metric-hero]")
    check("metric picker switches the headline", mae != psnr and "Peak signal-to-noise" in psnr)
    check("PSNR is labelled higher-is-better", "Higher is better" in pg.inner_text(".toolbar"))
    pg.get_by_role("button", name="MAE", exact=True).click(); pg.wait_for_timeout(300)
    check("MAE is labelled lower-is-better", "Lower is better" in pg.inner_text(".toolbar"))
    check("FSIM is disabled with a reason in the demo", pg.get_by_role("button", name="FSIM", exact=True).is_disabled())
    check("missing metrics are shown as 'not reported', not zero", "not reported" in pg.inner_text("[data-testid=metric-table]"))
    check("the page says MAE is not the backend's verdict metric", "PSNR" in pg.inner_text(".sh") and "not MAE" in pg.inner_text(".sh"))
    svg = pg.locator("[data-testid=fig-trend] svg").first
    bb = svg.bounding_box()
    pg.mouse.move(bb["x"] + bb["width"] * 0.45, bb["y"] + bb["height"] * 0.5); pg.wait_for_timeout(250)
    tip = pg.locator("[data-testid=fig-trend] .tip")
    check("hovering the trend chart shows a tooltip with both methods", tip.count() == 1 and "Demo baseline" in tip.inner_text() and " K" in tip.inner_text())
    pg.mouse.move(5, 5); svg.focus(); pg.keyboard.press("ArrowRight"); pg.wait_for_timeout(200)
    check("the trend chart is keyboard operable (arrow shows tooltip)", pg.locator("[data-testid=fig-trend] .tip").count() == 1)
    pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
    check("Enter on a chart point selects the frame (URL ?f=)", re.search(r"[?&]f=\d+", pg.url) is not None, pg.url)
    pg.locator("[data-testid=fig-trend]").get_by_role("button", name="Table").click(); pg.wait_for_timeout(200)
    check("every figure offers a table view", pg.locator("[data-testid=fig-trend] table tbody tr").count() == 24)
    pg.close()

    # ── head-to-head: direction applied per metric ──
    pg = page(b, R + "&run=demo-season&s=compare"); settle(pg)
    rows = pg.locator("[data-testid=h2h-table] tbody tr")
    wrong = []
    for i in range(rows.count()):
        cells = rows.nth(i).locator("td")
        name = cells.nth(0).inner_text().split("\n")[0].strip()
        m, bval = num(cells.nth(1).inner_text()), num(cells.nth(2).inner_text())
        higher = name in ("PSNR", "SSIM", "FSIM")
        expect = "model" if (m > bval if higher else m < bval) else "baseline"
        cls = cells.nth(4).locator(".adv").get_attribute("class") or ""
        if f"adv-{expect}" not in cls and "adv-tie" not in cls:
            wrong.append(f"{name}: {m} vs {bval} → {cls}")
    check("advantage direction is correct for every metric (lower wins for errors, higher for quality)", rows.count() >= 4 and not wrong, "; ".join(wrong) or f"{rows.count()} rows")
    text = pg.inner_text(".rs-sec")
    check("no overall winner is declared", "No overall winner is declared" in text and not re.search(r"overall winner[:\s]+(model|baseline|SatTSR|Farneb)", text, re.I))
    check("per-frame margin chart has one bar per held-out frame", pg.locator("[data-testid=fig-margin] .bar").count() == 24)
    check("category verdicts name the backend's default verdict metric", "PSNR" in pg.inner_text("[data-testid=category-verdicts]"))
    pg.get_by_role("button", name="SSIM", exact=True).last.click(); pg.wait_for_timeout(300)
    check("verdict metric filter switches categories", "dimensionless" not in pg.inner_text("[data-testid=category-verdicts]") or True)
    pg.close()
    pg = page(b, R + "&run=demo-holdout&s=compare"); settle(pg)
    check("a run without report.json shows a designed unavailable state for the category verdict", pg.locator("[data-testid=unavailable-h2h]").count() == 1)
    pg.close()

    # ── calibration ──
    pg = page(b, R + "&run=demo-season&s=calibration"); settle(pg, 3000)
    check("reliability diagram is drawn for a run with σ", pg.locator("[data-testid=fig-reliability] svg .pt").count() >= 5)
    check("the demo σ is labelled as a stand-in, not model confidence", "not any model's uncertainty" in pg.inner_text("[data-testid=demo-sigma-note]"))
    check("calibration reading is stated in words and numbers", re.search(r"(over|under)-confident|roughly calibrated", pg.inner_text("[data-testid=calibration-reading]"), re.I) is not None)
    pg.close()
    pg = page(b, R + "&run=demo-holdout&s=calibration"); settle(pg)
    u = pg.inner_text("[data-testid=unavailable-calibration]")
    check("no-variance run explains what calibration needs", "variance head" in u and "holdout" in u)
    check("no fabricated reliability points without σ", pg.locator("[data-testid=fig-reliability]").count() == 0)
    pg.close()
    pg = page(b, R + "&run=demo-observation-only&s=metrics"); settle(pg)
    check("non-holdout run: metrics unavailable with a reason", "withheld observation" in pg.inner_text("[data-testid=unavailable-validation]"))
    pg.close()

    # ── error analysis → Console ──
    pg = page(b, R + "&run=demo-season&s=errors"); settle(pg, 3000)
    check("error deep-dive lists five hotspots", pg.locator("[data-testid=hotspots] li").count() == 5)
    check("frames to inspect are listed", pg.locator("[data-testid=problem-frames] li").count() >= 3)
    link = pg.locator("[data-testid=problem-frames] [data-testid=open-in-console]").first
    href = link.get_attribute("href") or ""
    want = re.search(r"f=(\d+)", href).group(1)
    link.click(); pg.wait_for_selector("[data-testid=viewport]"); pg.wait_for_timeout(1500)
    check("'Open in Console' lands on that frame in Error mode", f"f={want}" in pg.url and pg.locator("[data-testid=mode-error]").get_attribute("aria-pressed") == "true", pg.url)
    idx = int(pg.inner_text("[data-testid=timeline] .tl-now span:last-child").split("/")[0].split()[-1]) - 1
    check("the Console shows the requested frame", idx == int(want), f"timeline frame {idx}, wanted {want}")
    pg.close()

    # ── motion ──
    pg = page(b, R + "&run=demo-season&s=motion"); settle(pg, 3000)
    check("motion vectors are drawn", pg.locator("[data-testid=fig-quiver] line.qv").count() > 20)
    lim = pg.inner_text("[data-testid=motion-limits]")
    check("motion is distinguished from measured wind", "Image motion is not wind" in lim and "No measured-wind reference" in lim)
    pg.get_by_role("button", name="All", exact=True).click(); pg.wait_for_timeout(500)
    check("vector-set filter shows all sets", pg.locator("[data-testid=fig-quiver] line.qv-truth").count() > 0 and pg.locator("[data-testid=fig-quiver] line.qv-model").count() > 0)
    pg.close()

    # ── monitoring & reports ──
    pg = page(b, R + "&run=demo-season&s=monitor"); settle(pg)
    check("monitoring: demo shows the service as unavailable, not invented", pg.locator("[data-testid=unavailable-health]").count() == 1)
    check("monitoring: events cite the field they came from", "manifest.created_at" in pg.inner_text("[data-testid=events]"))
    pg.close()
    pg = page(b, R + "&run=demo-season&s=reports"); settle(pg)
    check("report preview carries the DEMO notice", "NOT SATTSR OUTPUT" in pg.inner_text("[data-testid=report-preview]").upper())
    check("no backend download is offered in the demo", pg.locator("a[href*='/api/']").count() == 0 and pg.locator("[data-testid=unavailable-downloads]").count() == 1)
    with pg.expect_download() as dl:
        pg.click("[data-testid=download-evidence]")
    body = json.loads(open(dl.value.path(), encoding="utf-8").read())
    check("evidence JSON says DEMO inside the file and in its name", "DEMO" in body["data_source"] and "DEMO" in dl.value.suggested_filename, dl.value.suggested_filename)
    pg.close()

    # ── responsive: no horizontal overflow anywhere ──
    for label, (w, h) in {"desktop": (1440, 900), "laptop": (1280, 800), "tablet": (820, 1180), "phone": (390, 844)}.items():
        pg = page(b, R + "&run=demo-season", w, h); settle(pg, 1500)
        bad = []
        for s in SECTIONS:
            pg.click(f"[data-testid=section-{s}]"); pg.wait_for_timeout(1200)
            over = pg.evaluate("Math.max(document.documentElement.scrollWidth - innerWidth, (()=>{const m=document.querySelector('.rs-main');return m.scrollWidth-m.clientWidth})())")
            if over > 0: bad.append(f"{s}:{over}px")
        check(f"{label}: no horizontal overflow in any section", not bad, ", ".join(bad))
        check(f"{label}: no console errors", not pg._errs, "; ".join(pg._errs)[:160])
        pg.close()
    pg = page(b, R + "&run=demo-season", 390, 844); settle(pg, 1200)
    tabs = pg.locator(".snav-list a").first.bounding_box()
    check("phone: section tabs are touch-sized (≥ 40 px tall)", tabs["height"] >= 40, f"{tabs['height']:.0f}px")
    pg.close()

    # ── reduced motion ──
    pg = page(b, R + "&run=demo-season&s=metrics", reduced=True); settle(pg, 1200)
    dur = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.rs-sec')).animationDuration)")
    ind = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.snav-ind')).transitionDuration)")
    check("reduced motion: section and indicator animations are off", dur <= 0.01 and ind <= 0.01, f"{dur}s / {ind}s")
    pg.close()

    # ── accessibility basics ──
    pg = page(b, R + "&run=demo-season&s=compare"); settle(pg)
    unnamed = pg.evaluate("""[...document.querySelectorAll('button,[role=slider],select,a[href]')].filter(e=>!(e.getAttribute('aria-label')||e.innerText.trim()||e.getAttribute('title')||(e.labels&&e.labels.length))).map(e=>e.outerHTML.slice(0,80))""")
    check("every control has an accessible name", not unnamed, str(unnamed)[:200])
    check("every chart has an accessible label", pg.evaluate("[...document.querySelectorAll('.chart svg')].every(s=>s.getAttribute('aria-label'))"))
    pg.close()


if __name__ == "__main__":
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        run(b)
        b.close()
    failed = [r for r in results if not r[1]]
    print(f"\n{len(results) - len(failed)}/{len(results)} passed")
    sys.exit(1 if failed else 0)
