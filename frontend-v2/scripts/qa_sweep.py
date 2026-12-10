"""Functional sweep: operate every visible interactive control on every view, on a fresh page each time.

    python3 scripts/qa_sweep.py [desktop|phone]

For each control it records console/page errors, failed requests, and whether anything observable changed
(URL, DOM, aria-pressed, canvas pixels, scroll). A control that changes nothing and is not disabled is
reported as NO-EFFECT for a human to triage (some are legitimately idempotent, e.g. selecting the mode that is
already active). Disabled controls must carry a reason (title / aria-label / visible text).
Needs `npm run build` and `vite preview --port 5190 --host 127.0.0.1`.
"""
import hashlib
import json
import os
import sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get("BASE_URL", "http://127.0.0.1:5190/")
Q = "?source=demo&run=demo-season&f=5"
VIEWS = {
    "console/observe": Q,
    "console/compare": Q + "&mode=compare",
    "console/error": Q + "&mode=error",
    "console/sigma": Q + "&mode=sigma",
    "console/winds": Q + "&mode=winds",
    "console/export": Q + "&mode=export",
    "console/details": Q + "&insp=1",
    **{f"research/{s}": f"?source=demo&run=demo-season&view=research&s={s}" for s in ["overview", "metrics", "compare", "calibration", "errors", "motion", "monitor", "reports"]},
    "landing": "?source=demo&view=home&webgl=off",
}
SIZES = {"desktop": (1440, 900), "phone": (390, 844)}
# Elements that navigate away or download: verified by href, not clicked here (covered by the check suites).
SKIP_CLICK = ("download", "/api/")
SNAP = """() => {
  const q = (s) => [...document.querySelectorAll(s)];
  const cv = q('canvas').filter(c => c.width && c.height && !c.matches('[data-testid=hero-canvas]')).map(c => { try { const g = c.getContext('2d'); return g ? c.toDataURL().length + ':' + c.toDataURL().slice(-40) : 'gl'; } catch (e) { return 'x'; } });
  const scr = q('.rs-main,.landing,.insp,.stage').map(e => Math.round(e.scrollTop));
  return JSON.stringify({ url: location.search + location.pathname, html: document.body.innerHTML.length, text: document.body.innerText.slice(0, 4000), pressed: q('[aria-pressed]').map(e => e.getAttribute('aria-pressed')), sel: q('select').map(s => s.value), cv, scr, open: q('details').map(d => d.open), focus: document.activeElement && document.activeElement.className });
}"""

LIST = """() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && e.closest('[aria-hidden=true]') === null; };
  const out = [];
  document.querySelectorAll('button, [role=slider], select, summary, input, a[href]').forEach((e, i) => {
    if (!vis(e)) return;
    const name = (e.getAttribute('aria-label') || e.innerText || e.title || e.value || '').trim().replace(/\\s+/g, ' ').slice(0, 48);
    out.push({ i, tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', name, href: e.getAttribute('href') || '',
      disabled: e.disabled === true || e.getAttribute('aria-disabled') === 'true', pressed: e.getAttribute('aria-pressed'), reason: (e.title || '') });
  });
  return out;
}"""


def h(s: str) -> str:
    return hashlib.md5(s.encode()).hexdigest()[:8]


def main():
    which = sys.argv[1] if len(sys.argv) > 1 else "desktop"
    w, hgt = SIZES[which]
    rows, problems = [], []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH", "/usr/bin/google-chrome"), args=["--no-sandbox"])

        def fresh(url):
            ctx = b.new_context(viewport={"width": w, "height": hgt})
            pg = ctx.new_page()
            errs = []
            pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda x: errs.append("pageerror: " + str(x)))
            pg.on("response", lambda r: errs.append(f"HTTP {r.status} {r.url}") if r.status >= 400 else None)
            pg.on("dialog", lambda d: d.dismiss())
            pg.goto(BASE + url)
            pg.wait_for_selector("[data-testid=viewport], [data-testid=research] .rs-sec, [data-testid=landing]", timeout=30000)
            pg.wait_for_timeout(1800)
            return ctx, pg, errs

        for name, url in VIEWS.items():
            ctx, pg, errs = fresh(url)
            if name.startswith("console") and which == "phone":
                # phone: details live in a sheet, opened via the rail
                pass
            elements = pg.evaluate(LIST)
            pg.close(); ctx.close()
            print(f"\n== {name} ({which}): {len(elements)} controls")
            for el in elements:
                label = f"{el['tag']}{'[' + el['role'] + ']' if el['role'] else ''} “{el['name']}”"
                if el["tag"] == "a":
                    ok = bool(el["href"]) and el["href"] != "#"
                    rows.append((name, label, "LINK", "ok" if ok else "DEAD-LINK"))
                    if not ok: problems.append((name, label, "dead link"))
                    continue
                if el["disabled"]:
                    has_reason = bool(el["name"]) or bool(el["reason"])
                    rows.append((name, label, "DISABLED", "reason shown" if has_reason else "NO REASON"))
                    if not has_reason: problems.append((name, label, "disabled with no reason"))
                    continue
                ctx, pg, errs = fresh(url)
                sel = "button, [role=slider], select, summary, input, a[href]"
                target = pg.locator(sel).nth(el["i"])
                try:
                    before = pg.evaluate(SNAP)
                    if el["tag"] == "select":
                        vals = target.evaluate("s => [...s.options].map(o => o.value)")
                        cur = target.input_value()
                        nxt = next((v for v in vals if v != cur), cur)
                        target.select_option(nxt)
                    elif el["role"] == "slider":
                        target.focus(); pg.keyboard.press("ArrowRight")
                    elif el["tag"] == "input":
                        target.fill("3")
                    else:
                        target.scroll_into_view_if_needed(timeout=2000)
                        target.click(timeout=4000)
                    pg.wait_for_timeout(900)
                    after = pg.evaluate(SNAP)
                    changed = before != after
                    rows.append((name, label, "OPERATED", "changed" if changed else "NO-EFFECT"))
                    if not changed:
                        active_toggle = el["pressed"] == "true"
                        problems.append((name, label, "no observable effect" + (" (already-active toggle)" if active_toggle else "")))
                    if errs:
                        problems.append((name, label, "errors: " + " | ".join(errs)[:200]))
                except Exception as e:  # noqa: BLE001
                    rows.append((name, label, "OPERATED", f"FAILED {str(e)[:60]}"))
                    problems.append((name, label, f"could not operate: {str(e)[:80]}"))
                pg.close(); ctx.close()
        b.close()

    n_ok = sum(1 for r in rows if r[3] in ("changed", "ok", "reason shown"))
    print(f"\n{len(rows)} controls inspected, {n_ok} fine, {len(problems)} flagged")
    for v, l, why in problems:
        print(f"  FLAG {v:20s} {l:60s} {why}")
    out = os.environ.get("SWEEP_OUT") or os.path.join("screenshots", "_tmp", f"sweep_{which}.json")   # screenshots/_tmp is git-ignored
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    json.dump(rows, open(out, "w"), indent=1)


if __name__ == "__main__":
    main()
