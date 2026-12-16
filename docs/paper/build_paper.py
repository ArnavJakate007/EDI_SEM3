"""Build the SatTSR IEEE-format paper: HTML (two-column) -> PDF via headless Edge/Chrome.

    .venv/Scripts/python.exe docs/paper/make_figures.py   # data figures
    .venv/Scripts/python.exe docs/paper/build_paper.py    # HTML + PDF

Citations are written as [@key] or [@a, @b] in paper_body.html and numbered in order of
first appearance (IEEE rule); only cited entries of refs.REFS enter the reference list.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from refs import REFS  # noqa: E402

OUT_HTML = HERE / "SatTSR_IEEE_Paper.html"
OUT_PDF = HERE / "SatTSR_IEEE_Paper.pdf"

# Institutional running head, after the department's own paper convention (cf. the ASEP1
# format: "F.Y.B. Tech Students' ... Paper, SEM 1 A.Y. 2024-25 / Vishwakarma Institute of
# Technology, Pune, INDIA."). This project is S.Y., EDI, Semester 3, A.Y. 2026-27 (per the
# EDI report's own cover page). Must be a literal Unicode character, not an HTML entity:
# CSS `content:` strings are not parsed as HTML, so "&middot;" would print as those 7 chars.
RUNNING_HEAD = (
    "S.Y. B.Tech Students’ Engineering Design and Innovation (EDI) Project Paper, "
    "SEM 3, A.Y. 2026–27 · Vishwakarma Institute of Technology, Pune, INDIA."
)

CSS = r"""
@page {
  size: Letter;
  margin: 0.72in 0.62in 0.8in 0.62in;
  @top-center {
    content: "%RUNNING%";
    font-family: "Times New Roman", Times, serif; font-size: 8.5pt; font-weight: bold; color: #000;
    vertical-align: bottom; padding-bottom: 5pt;
    border-bottom: 0.5pt solid #777;
  }
  @bottom-center {
    content: "Page " counter(page) " of " counter(pages);
    font-family: "Times New Roman", Times, serif; font-size: 8pt; color: #333;
    vertical-align: top; padding-top: 6pt; border-top: 0.5pt solid #777;
  }
}
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0; font-family: "Times New Roman", Times, serif; font-size: 10pt;
  line-height: 1.16; color: #000; text-rendering: geometricPrecision;
}
.titleblock { text-align: center; margin: 2pt 0 10pt; }
.titleblock h1 { font-size: 22pt; font-weight: bold; line-height: 1.12; margin: 0 0 9pt; }
.titleblock .authors { font-size: 11pt; margin-bottom: 7pt; }
.titleblock .dept { font-size: 10pt; font-weight: bold; margin-bottom: 2pt; }
.titleblock .affil { font-size: 10pt; font-weight: bold; }
.cols { column-count: 2; column-gap: 0.24in; column-fill: auto; text-align: justify; hyphens: auto; }
p { margin: 0; text-indent: 1em; }
p.first, .abstract p, .keywords { text-indent: 0; }
.abstract p { font-size: 9pt; line-height: 1.15; margin-bottom: 6pt; }
.abstract b { font-weight: bold; }
h2 {
  font-size: 10pt; font-weight: normal; font-variant: small-caps; text-align: center;
  margin: 10pt 0 5pt; letter-spacing: 0.3pt; break-after: avoid;
}
h2.unnum { margin-top: 12pt; }
h3 { font-size: 10pt; font-weight: normal; font-style: italic; margin: 7pt 0 3pt; break-after: avoid; }
ul.contrib, ol.fw { margin: 3pt 0 3pt; padding-left: 1.3em; }
ul.contrib li, ol.fw li { margin-bottom: 2pt; }
sub, sup { font-size: 70%; line-height: 0; }
tt { font-family: "Consolas", "Courier New", monospace; font-size: 85%; }
figure { margin: 8pt 0 8pt; text-align: center; break-inside: avoid; }
figure img { display: block; margin: 0 auto; }
figure.span { column-span: all; margin: 6pt 0 10pt; }
figcaption { font-size: 8pt; line-height: 1.18; text-align: justify; margin-top: 4pt; }
figure.span figcaption { padding: 0 0.1in; }
.fl { font-weight: normal; }
.tbl { margin: 8pt 0 8pt; break-inside: avoid; }
.tcap { font-size: 8pt; font-variant: small-caps; text-align: center; line-height: 1.25; margin-bottom: 3pt; letter-spacing: 0.2pt; }
table { width: 100%; border-collapse: collapse; font-size: 7.5pt; line-height: 1.2; text-align: left; }
table thead tr { border-top: 1pt solid #000; border-bottom: 0.6pt solid #000; }
table tbody tr:last-child { border-bottom: 1pt solid #000; }
table th { font-weight: bold; padding: 2.2pt 3pt; vertical-align: bottom; }
table td { padding: 1.8pt 3pt; vertical-align: top; }
table.num td:not(:first-child), table.num th:not(:first-child) { white-space: nowrap; }
table tr.sep { border-top: 0.4pt solid #888; }
td.ok { color: #0b6b3a; } td.no { color: #a8261b; } td.mix { color: #8a5a00; }
.eq { display: flex; align-items: center; justify-content: center; position: relative; margin: 5pt 0 5pt; break-inside: avoid; }
.eq math { font-size: 10.5pt; }
.eqn { position: absolute; right: 0; font-size: 10pt; }
.refs { font-size: 7.6pt; line-height: 1.17; text-align: left; }
.refs h2 { font-size: 10pt; }
.refs ol { list-style: none; margin: 0; padding: 0; }
.refs li { display: grid; grid-template-columns: 2.1em 1fr; column-gap: 0.2em; margin-bottom: 2.2pt; break-inside: avoid; }
.refs .rn { text-align: right; }
.refs a { color: inherit; text-decoration: none; word-break: break-all; }
"""

TITLE = """
<header class="titleblock">
  <h1>SatTSR: Cross-Sensor Temporal Super-Resolution<br/>for Geostationary Thermal Imagery</h1>
  <div class="authors">Yashwant Dongre, Arnav Jakate, Jaimin Chudasama, Jayesh Vishwakarma, Jiya Bhandari</div>
  <div class="dept">Department of Computer Engineering</div>
  <div class="affil">Vishwakarma Institute of Technology, Pune, Maharashtra, India</div>
</header>
"""

CITE = re.compile(r"\[@([^\]]+)\]")


def number_citations(body: str) -> tuple[str, list[str]]:
    order: list[str] = []
    for m in CITE.finditer(body):
        for key in (k.strip().lstrip("@") for k in m.group(1).split(",")):
            if key not in REFS:
                raise SystemExit(f"unknown citation key: {key}")
            if key not in order:
                order.append(key)
    num = {k: i + 1 for i, k in enumerate(order)}

    def fmt(m: re.Match) -> str:
        ns = sorted({num[k.strip().lstrip("@")] for k in m.group(1).split(",")})
        parts, run = [], [ns[0]]
        for n in ns[1:]:
            if n == run[-1] + 1:
                run.append(n)
            else:
                parts.append(run)
                run = [n]
        parts.append(run)
        out = []
        for r in parts:
            if len(r) >= 3:
                out.append(
                    f'<a href="#ref{r[0]}">[{r[0]}]</a>&ndash;<a href="#ref{r[-1]}">[{r[-1]}]</a>'
                )
            else:
                out.extend(f'<a href="#ref{n}">[{n}]</a>' for n in r)
        return ", ".join(out)

    return CITE.sub(fmt, body), order


def references(order: list[str]) -> str:
    items = "\n".join(
        f'<li id="ref{i}"><span class="rn">[{i}]</span><span>{REFS[k][0]}</span></li>'
        for i, k in enumerate(order, 1)
    )
    return f'<section class="refs"><h2 class="unnum">References</h2><ol>{items}</ol></section>'


def find_browser() -> str | None:
    for p in (
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    ):
        if Path(p).exists():
            return p
    return shutil.which("msedge") or shutil.which("chrome") or shutil.which("chromium")


def main() -> None:
    body = (HERE / "paper_body.html").read_text(encoding="utf-8")
    body, order = number_citations(body)
    html = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<title>SatTSR: Cross-Sensor Temporal Super-Resolution for Geostationary Thermal Imagery</title>
<style>{CSS.replace("%RUNNING%", RUNNING_HEAD)}</style></head>
<body>{TITLE}<div class="cols">{body}{references(order)}</div></body></html>"""
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"{len(order)} references cited; HTML -> {OUT_HTML}")

    browser = find_browser()
    if not browser:
        print("no Chromium-based browser found; open the HTML and print to PDF manually")
        return
    subprocess.run(
        [
            browser,
            "--headless=new",
            "--disable-gpu",
            "--no-pdf-header-footer",
            "--run-all-compositor-stages-before-draw",
            "--virtual-time-budget=15000",
            f"--print-to-pdf={OUT_PDF}",
            OUT_HTML.as_uri(),
        ],
        check=True,
        capture_output=True,
        timeout=180,
    )
    print(f"PDF -> {OUT_PDF} ({OUT_PDF.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    main()
