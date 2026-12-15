// Chart export. SVG charts serialise straight to a file; both SVG and canvas charts
// rasterise to PNG. Downloads use a blob URL, which works in a normal page.

function save(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking too early cancels the download: the browser needs the blob alive until
  // it has committed the file to disk, which is not signalled to the page.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Tokens a chart can reference; they must travel with the exported file. */
const EXPORTED_TOKENS = [
  "--success", "--critical", "--warning", "--border", "--divider", "--surface", "--text", "--text-muted",
  "--accent", "--accent-steel", "--c-synthetic", "--c-truth", "--c-model-advantage",
  "--c-baseline-advantage", "--c-neutral", "--c-critical", "--c-reference",
];

/** Inline the tokens an exported SVG needs, since it leaves the page's stylesheet behind. */
function standalone(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const style = getComputedStyle(document.documentElement);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.style.background = style.getPropertyValue("--surface").trim() || "#ffffff";
  for (const token of EXPORTED_TOKENS) {
    const value = style.getPropertyValue(token).trim();
    if (value) clone.style.setProperty(token, value);
  }
  // currentColor resolves against the page; freeze it at the exported value.
  clone.setAttribute("color", style.getPropertyValue("--text").trim() || "#000000");
  return new XMLSerializer().serializeToString(clone);
}

export function downloadSVG(svg: SVGSVGElement, filename: string) {
  save(new Blob([standalone(svg)], { type: "image/svg+xml;charset=utf-8" }), filename);
}

export async function downloadSVGasPNG(svg: SVGSVGElement, filename: string, scale = 2) {
  const source = standalone(svg);
  const url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const box = svg.viewBox.baseVal;
    const width = (box?.width || svg.clientWidth || 640) * scale;
    const height = (box?.height || svg.clientHeight || 360) * scale;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#fff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    await new Promise<void>((resolve) =>
      canvas.toBlob((blob) => {
        if (blob) save(blob, filename);
        resolve();
      }, "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadCanvasPNG(canvas: HTMLCanvasElement, filename: string) {
  // Repaint onto an opaque background: Chart.js canvases are transparent, which
  // turns black on a light viewer.
  const out = document.createElement("canvas");
  out.width = canvas.width;
  out.height = canvas.height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--surface").trim() || "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0);
  out.toBlob((blob) => blob && save(blob, filename), "image/png");
}
