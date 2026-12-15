import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { loadEarthMap, paletteFor, readPixels, type EarthMap } from "./earthMap";
import { FANI_BBOX } from "./faniTrack";
import { outline, paintGlobe, viewAt, type Inset, type Rect } from "./orbitView";

// The page's one scroll-driven effect. The stage is pinned and the scroll plays a
// single timeline of 100 units: the globe turns from Africa to the Bay of Bengal, the
// camera moves to INSAT-3DR's place over 0N 74E and descends to the storm, the three
// frames follow one another, and the track is drawn. Loaded only where it runs, so
// phones, reduced motion and Save-Data never fetch GSAP.

/** How far the visitor scrolls with the stage held, in screens. .orbit[data-live] reserves the same. */
export const PINNED_SCREENS = 3.2;

/** Timeline positions at which the second, third and fourth steps take over. */
export const STEP_AT = [24, 51, 78];

const AFRICA = { lon: 35, lat: -10 };        // where the hero's Earth starts
const BAY = { lon: 86, lat: 14 };
const INSAT_3DR = { lon: 74, lat: 0 };       // over the equator, at its own longitude

/** Timeline position to the step it belongs to. */
export function stepAt(position: number): number {
  return STEP_AT.filter((at) => position >= at).length;
}

export function readout(lat: number, lon: number): string {
  // toFixed(1) first, so a camera a hair south of the equator never reads "0.0°S".
  const north = Number(lat.toFixed(1));
  return `Camera over ${Math.abs(north).toFixed(1)}°${north < 0 ? "S" : "N"}, ${lon.toFixed(1)}°E`;
}

interface Scene {
  lat: number;
  lon: number;
  zoom: number;
  /** The INSAT frame laid on the globe, and the line around it. */
  frame: number;
}

const DRAFT_MS = 12;                         // what a frame may cost while the page is scrolling
const SETTLE_MS = 140;                       // stillness before the full-resolution redraw

/** Paints scenes onto the stage's canvas, coarser while moving, sharp once still. */
function createPainter(canvas: HTMLCanvasElement, stage: HTMLElement, frameBox: HTMLElement, map: EarthMap, inset: Inset) {
  const ctx = canvas.getContext("2d");
  const buffer = document.createElement("canvas");
  const bufferCtx = buffer.getContext("2d");
  if (!ctx || !bufferCtx) throw new Error("no 2D canvas");
  const palette = paletteFor(canvas);
  const line = getComputedStyle(canvas).getPropertyValue("--accent").trim();
  let size = { w: 0, h: 0 }, frame: Rect = { x: 0, y: 0, w: 0, h: 0 }, density = 1;
  let quality = 0.8, settle = 0;

  const measure = () => {
    const box = stage.getBoundingClientRect(), target = frameBox.getBoundingClientRect();
    size = { w: box.width, h: box.height };
    frame = { x: target.left - box.left, y: target.top - box.top, w: target.width, h: target.height };
    density = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size.w * density);
    canvas.height = Math.round(size.h * density);
  };

  const render = (scene: Scene, scale: number) => {
    if (size.w < 2 || frame.w < 2) return;
    const view = viewAt(scene, scene.zoom, size, frame, FANI_BBOX);
    const { window: win } = view;
    const bw = Math.max(2, Math.round(win.w * density * scale)), bh = Math.max(2, Math.round(win.h * density * scale));
    if (buffer.width !== bw || buffer.height !== bh) { buffer.width = bw; buffer.height = bh; }
    const image = bufferCtx.createImageData(bw, bh);
    // The cloud map is a 20 km picture and the scan a 5 km one: it darkens on the way
    // down, before it would blur beside it.
    paintGlobe(new Uint32Array(image.data.buffer), bw, bh, view, scene, map, palette, inset, scene.frame, 1 - 0.8 * scene.zoom);
    bufferCtx.putImageData(image, 0, 0);

    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(buffer, win.x, win.y, win.w, win.h);
    if (scene.frame <= 0) return;
    const edge = outline(FANI_BBOX, scene, view);
    if (!edge.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(win.x, win.y, win.w, win.h);
    ctx.clip();
    ctx.globalAlpha = scene.frame * (1 - scene.zoom);     // gone by the time the frame is the window
    ctx.strokeStyle = line;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    edge.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  return {
    measure,
    draw(scene: Scene) {
      window.clearTimeout(settle);
      const started = performance.now();
      render(scene, quality);
      const took = performance.now() - started;
      if (took > DRAFT_MS) quality = Math.max(0.35, quality * 0.88);
      else if (took < DRAFT_MS / 2) quality = Math.min(1, quality * 1.06);
      settle = window.setTimeout(() => render(scene, 1), SETTLE_MS);
    },
    stop() { window.clearTimeout(settle); },
  };
}

/**
 * Pins the stage and wires the timeline to the scroll. The markup is already whole
 * and readable without it; everything set here is undone by the returned function.
 * `onFail` is called if the globe's pictures cannot be had, to fall back to the stills.
 */
export function mountOrbit(section: HTMLElement, firstFrame: string, onFail: () => void): () => void {
  gsap.registerPlugin(ScrollTrigger);
  const find = <T extends Element>(selector: string) => section.querySelector(selector) as T;
  const stage = find<HTMLElement>(".orbit__stage");
  const sky = find<HTMLElement>(".orbit__sky");
  const canvas = find<HTMLCanvasElement>(".orbit__globe");
  const readoutEl = find<HTMLElement>(".orbit__readout");
  const steps = [...section.querySelectorAll<HTMLElement>(".orbit__step")];
  const [a, b, c] = ["a", "b", "c"].map((key) => ({
    picture: find<HTMLElement>(`[data-frame="${key}"] .orbit__picture`),
    caption: find<HTMLElement>(`[data-frame="${key}"] figcaption`),
  }));

  const scene: Scene = { ...AFRICA, zoom: 0, frame: 0 };
  let painter: ReturnType<typeof createPainter> | null = null;
  let stopped = false;
  let drawn = "";

  const paint = () => {
    const key = `${scene.lat},${scene.lon},${scene.zoom},${scene.frame}`;
    if (!painter || key === drawn) return;                // the later steps leave the globe alone
    drawn = key;
    painter.draw({ ...scene });
  };
  const follow = (timeline: gsap.core.Timeline) => {
    const step = stepAt(timeline.time());
    steps.forEach((el, i) => { if (i === step) el.dataset.active = ""; else delete el.dataset.active; });
    readoutEl.textContent = readout(scene.lat, scene.lon);
    paint();
  };

  const context = gsap.context(() => {
    gsap.set([a, b, c].flatMap((f) => [f.picture, f.caption]), { opacity: 0 });
    const timeline = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: stage,
        pin: stage,
        start: "top top",
        end: () => `+=${Math.round(window.innerHeight * PINNED_SCREENS)}`,
        scrub: 0.4,
        invalidateOnRefresh: true,
        onRefresh: () => { painter?.measure(); drawn = ""; paint(); },
      },
      onUpdate: () => follow(timeline),
    });

    // 1. Turn: Africa to the Bay of Bengal.
    timeline.to(scene, { ...BAY, duration: 22, ease: "sine.inOut" }, 0);
    // 2. INSAT-3DR's seat, the storm's frame laid on the globe where it was scanned, and the descent.
    timeline.to(scene, { ...INSAT_3DR, duration: 12, ease: "sine.inOut" }, 24);
    timeline.to(scene, { frame: 1, duration: 6 }, 27);
    timeline.to(scene, { zoom: 1, duration: 14, ease: "sine.inOut" }, 36);
    // 3. Three frames, half an hour apart. Captions swap end to end so two never overprint.
    timeline.to(a.picture, { opacity: 1, duration: 2 }, 50).to(a.caption, { opacity: 1, duration: 2 }, 50);
    timeline.fromTo(canvas, { opacity: 1 }, { opacity: 0, duration: 1 }, 52);
    timeline.to(a.caption, { opacity: 0, duration: 1.5 }, 58).to(b.caption, { opacity: 1, duration: 1.5 }, 59.5);
    timeline.to(b.picture, { opacity: 1, duration: 3 }, 58);
    timeline.to(b.caption, { opacity: 0, duration: 1.5 }, 70).to(c.caption, { opacity: 1, duration: 1.5 }, 71.5);
    timeline.to(c.picture, { opacity: 1, duration: 3 }, 70);
    timeline.set([a.picture, b.picture], { opacity: 0 }, 73);
    // 4. The track, south to north, and then the storm's place on it.
    const reveal = find<SVGPathElement>(".orbit__track-reveal");
    timeline.fromTo(reveal, { strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 15 }, 79);
    timeline.fromTo(section.querySelectorAll(".orbit__track-label"), { opacity: 0 }, { opacity: 1, duration: 2, stagger: 12 }, 79);
    timeline.fromTo(find(".orbit__track-storm"), { opacity: 0 }, { opacity: 1, duration: 2 }, 90);
    timeline.set({}, {}, 100);                            // hold the finished picture to the end
    follow(timeline);
  }, section);

  // The globe fades in once the stage has most of the screen, so it never shares it
  // with the hero's Earth leaving above.
  const arrival = new IntersectionObserver(([entry]) => {
    sky.classList.toggle("is-shown", entry.intersectionRatio > 0.6);
  }, { threshold: [0, 0.6, 1] });

  void Promise.all([loadEarthMap(), readPixels(firstFrame)]).then(([map, image]) => {
    if (stopped) return;
    painter = createPainter(canvas, stage, find(".orbit__frames"), map, { image, bbox: FANI_BBOX });
    painter.measure();
    paint();
    arrival.observe(stage);
  }).catch(() => { if (!stopped) onFail(); });
  // The hero above may settle by a line when its typeface arrives.
  void document.fonts?.ready.then(() => { if (!stopped) ScrollTrigger.refresh(); });

  return () => {
    stopped = true;
    painter?.stop();
    arrival.disconnect();
    sky.classList.remove("is-shown");
    context.revert();
    steps.forEach((el) => delete el.dataset.active);
  };
}
