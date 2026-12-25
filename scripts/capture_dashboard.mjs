// Screenshot the running dashboard with a local Chrome, using Node's built-in
// WebSocket to speak the DevTools protocol. No dependency is added.
//
//   SATTSR_RUNS_DIR=<folder holding only GOES-19 runs> uvicorn web.app:app --port 8765
//   node scripts/capture_dashboard.mjs <run-id> [port]
//
// The landing page is never loaded: it contains INSAT imagery. Every shot is
// refused if the page shows any INSAT run or image.

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const runId = process.argv[2];
const port = process.argv[3] ?? "8765";
if (!runId) throw new Error("usage: node scripts/capture_dashboard.mjs <run-id> [port]");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs", "assets", "dashboard");
mkdirSync(out, { recursive: true });

const chrome =
  process.env.CHROME ??
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find(existsSync);
if (!chrome) throw new Error("set CHROME to a Chrome or Chromium executable");

const WIDTH = 1440;
const HEIGHT = 900;
// name, tab, frame number (1-based; even numbers are synthetic), buttons to press,
// and optionally an element to crop to.
const SHOTS = [
  { name: "overview", tab: "metrics", frame: 12, clicks: [] },
  { name: "satellite-view", tab: "metrics", frame: 12, clicks: ["Focus"] },
  { name: "comparison", tab: "error", frame: 12, clicks: ["Focus", "Advantage"] },
  { name: "confidence", tab: "confidence", frame: 12, clicks: ["Focus", "σ"] },
  { name: "metrics", tab: "metrics", frame: 12, clicks: [], crop: "#panel-metrics" },
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const debugPort = 9333;
const browser = spawn(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${mkdtempSync(join(tmpdir(), "sattsr-shot-"))}`,
  "about:blank",
]);

async function connect() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      const page = pages.find((p) => p.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {
      /* not listening yet */
    }
    await sleep(200);
  }
  throw new Error("Chrome did not start");
}

try {
  const socket = new WebSocket(await connect());
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) waiting.get(message.id)?.(message);
    else if (message.method === "Runtime.exceptionThrown")
      errors.push(message.params.exceptionDetails.text);
  };
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      const current = ++id;
      waiting.set(current, (reply) =>
        reply.error ? fail(new Error(`${method}: ${reply.error.message}`)) : done(reply.result),
      );
      socket.send(JSON.stringify({ id: current, method, params }));
    });
  const evaluate = async (expression) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: false,
  });

  for (const shot of SHOTS) {
    // A blank page in between, so each shot starts from a fresh application load.
    await send("Page.navigate", { url: "about:blank" });
    await send("Page.navigate", {
      url: `http://127.0.0.1:${port}/#/dashboard?run=${runId}&tab=${shot.tab}&frame=${shot.frame}`,
    });
    await sleep(6000);
    for (const label of shot.clicks) {
      const pressed = await evaluate(
        `(() => { const b = [...document.querySelectorAll("button")].find((e) =>
           (e.textContent.trim() || e.getAttribute("aria-label") || "").startsWith(${JSON.stringify(label)}));
           if (b) b.click(); return Boolean(b); })()`,
      );
      if (!pressed) console.log(`${shot.name}: no button "${label}"`);
      await sleep(1500);
    }
    const insat = await evaluate(
      `/insat/i.test(document.body.innerText) ||
       [...document.images].some((i) => /insat|observed-0|synthetic-0|recon|frame-a/i.test(i.src))`,
    );
    if (insat) throw new Error(`${shot.name}: the page mentions or shows INSAT; not saved`);
    const options = { format: "png" };
    if (shot.crop) {
      const box = await evaluate(
        `(() => { const r = document.querySelector(${JSON.stringify(shot.crop)})
           .getBoundingClientRect(); return { x: r.left, y: r.top + scrollY,
           width: r.width, height: r.height }; })()`,
      );
      // 70px above the panel keeps its tab bar in the picture.
      options.clip = { ...box, y: box.y - 70, height: box.height + 90, scale: 1 };
      options.captureBeyondViewport = true;
    }
    const { data } = await send("Page.captureScreenshot", options);
    writeFileSync(join(out, `${shot.name}.png`), Buffer.from(data, "base64"));
    console.log(`wrote docs/assets/dashboard/${shot.name}.png`);
  }
  if (errors.length) console.log(`page errors: ${errors.join(" | ")}`);
  socket.close();
} finally {
  browser.kill();
}
