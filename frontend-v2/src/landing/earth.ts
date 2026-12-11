// The hero scene: a shaded Earth (NASA Blue Marble surface, procedural clouds), an atmospheric rim,
// a geostationary weather satellite and its orbit. Loaded lazily (this file pulls in three.js), and only
// when WebGL is available. See HeroScene.tsx for the fallback.
//
// Physics kept honest: a geostationary satellite orbits once per sidereal day, the same rate the Earth
// turns, so it stays above one longitude. Here the Earth and the satellite pivot rotate at the same
// angular rate. The orbit radius is NOT to scale (the real one is about 6.6 Earth radii) and the spin is
// sped up so the motion is visible.

import * as THREE from "three";
import { cloudAlpha } from "./noise";
import { easeOutCubic, lerp, smoothstep, type ScrollState } from "./math";

export type SceneOptions = {
  canvas: HTMLCanvasElement;
  /** The WebGL2 context already created on `canvas` (see HeroScene). */
  context: WebGL2RenderingContext;
  /** Small screens and weak devices: lower texture size, fewer segments, capped pixel ratio. */
  lowPower: boolean;
  reducedMotion: boolean;
  textureBase: string;
};

export type SceneHandle = {
  setScroll(s: ScrollState): void;
  resize(width: number, height: number): void;
  setRunning(on: boolean): void;
  dispose(): void;
};

const SAT_LON_DEG = 82;        // over the Indian Ocean basin, near INSAT-3DS; illustrative
const ORBIT_R = 1.62;          // Earth radii; stylised, not to scale
const AXIAL_TILT = THREE.MathUtils.degToRad(-23.4);   // sign chosen for the composition; the equator and the orbit plane are the same plane
const SPIN_RATE = (Math.PI * 2) / 1500;  // one turn per 25 minutes: sped up ~58x from the real day, still calm
const SUN = new THREE.Vector3(-0.78, 0.38, 0.62).normalize();

type Frame = { fov: number; dist: number; target: [number, number, number]; elev: number; yaw: number; roll: number };

/** Camera keyframes. `aspect` < 1 is the portrait phone layout. */
function frames(aspect: number): { hero: Frame; mid: Frame; end: Frame } {
  // Placement worked out by projecting the Earth, the orbit ring and the satellite through this camera (see the
  // notes in the Phase 4 hand-off): the globe low and large, the orbit arcing across it, the satellite at the limb.
  // Phones are narrower than tablets: the whole globe has to fit the width, in the band between the buttons and the
  // caption at the foot of the hero.
  if (aspect < 0.6) {
    return {
      hero: { fov: 30, dist: 10.4, target: [0, 1.64, 0], elev: -0.3, yaw: 0.1, roll: -0.04 },
      mid: { fov: 30, dist: 5.4, target: [0.3, 1.2, 0], elev: -0.1, yaw: 0.5, roll: -0.1 },
      end: { fov: 30, dist: 5.2, target: [0, 1.62, 0], elev: 0.12, yaw: 0.0, roll: 0 },
    };
  }
  if (aspect < 0.85) {
    return {
      hero: { fov: 30, dist: 7.4, target: [0, 1.55, 0], elev: -0.3, yaw: 0.1, roll: -0.04 },
      mid: { fov: 30, dist: 5.4, target: [0.3, 1.2, 0], elev: -0.1, yaw: 0.5, roll: -0.1 },
      end: { fov: 30, dist: 5.2, target: [0, 1.62, 0], elev: 0.12, yaw: 0.0, roll: 0 },
    };
  }
  // Wide screens: the globe's centre sits a fixed fraction (a little over half) of the view width to the right of the copy,
  // so the satellite clears the headline at 1440 and at 1920 alike (a fixed world-space offset drifts towards the
  // text as the aspect ratio grows).
  const heroX = -0.62 * 4.6 * Math.tan((30 * Math.PI) / 360) * Math.min(Math.max(aspect, 1.2), 2.2);
  return {
    hero: { fov: 30, dist: 4.6, target: [heroX, 0.1, 0], elev: 0.28, yaw: 0.12, roll: -0.05 },
    mid: { fov: 30, dist: 3.3, target: [-0.2, 0.2, 0], elev: 0.45, yaw: 0.55, roll: -0.1 },
    end: { fov: 30, dist: 3.6, target: [0, 1.39, 0], elev: 0.1, yaw: 0.0, roll: 0 },
  };
}

function mixFrame(a: Frame, b: Frame, t: number): Frame {
  return {
    fov: lerp(a.fov, b.fov, t), dist: lerp(a.dist, b.dist, t), elev: lerp(a.elev, b.elev, t), yaw: lerp(a.yaw, b.yaw, t), roll: lerp(a.roll, b.roll, t),
    target: [lerp(a.target[0], b.target[0], t), lerp(a.target[1], b.target[1], t), lerp(a.target[2], b.target[2], t)],
  };
}

function loadTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, (t) => resolve(t), undefined, () => reject(new Error(`texture ${url} failed`)));
  });
}

/** Ocean mask for the specular glint, derived from the surface texture colours (blue-dominant, dark = water). */
function oceanMask(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) {
    const r = d.data[i], gg = d.data[i + 1], b = d.data[i + 2];
    const water = b > r * 1.25 && b >= gg * 0.92 && r + gg + b < 520 ? 255 : 0;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = water; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return c;
}

/**
 * Cloud texture painted a few milliseconds per animation frame, so the page never stalls however slow the device is
 * (a fixed number of rows per frame cost 100+ ms slices on a desktop software renderer, and far more on a phone).
 */
function paintClouds(w: number, h: number, onDone: (c: HTMLCanvasElement) => void): () => void {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  const img = g.createImageData(w, h);
  const BUDGET_MS = 10;
  let row = 0, raf = 0, dead = false;
  const tick = () => {
    if (dead) return;
    const t0 = performance.now();
    while (row < h && performance.now() - t0 < BUDGET_MS) {
      for (let x = 0; x < w; x++) {
        const a = cloudAlpha((x + 0.5) / w, 1 - (row + 0.5) / h);   // texture v is 1 at the top (north), image rows start at the top
        const i = (row * w + x) * 4;
        img.data[i] = 246; img.data[i + 1] = 249; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 255);
      }
      row++;
    }
    if (row < h) raf = requestAnimationFrame(tick); else { g.putImageData(img, 0, 0); onDone(c); }
  };
  raf = requestAnimationFrame(tick);
  return () => { dead = true; cancelAnimationFrame(raf); };
}

function panelTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 128; c.height = 512;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 128, 512);
  grad.addColorStop(0, "#0b1a3d"); grad.addColorStop(1, "#142a5c");
  g.fillStyle = grad; g.fillRect(0, 0, 128, 512);
  g.strokeStyle = "rgba(170,190,225,.38)"; g.lineWidth = 1;
  for (let x = 0; x <= 128; x += 21.33) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (let y = 0; y <= 512; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const ATMOS_VERT = /* glsl */ `
  varying vec3 vWN; varying vec3 vWP;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWP = wp.xyz; vWN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const RIM_FRAG = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uColor; uniform float uPower; uniform float uStrength;
  varying vec3 vWN; varying vec3 vWP;
  void main() {
    vec3 n = normalize(vWN); vec3 v = normalize(cameraPosition - vWP);
    float f = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), uPower);
    float lit = smoothstep(-0.25, 0.55, dot(n, uSun));
    gl_FragColor = vec4(uColor * f * (0.12 + 0.88 * lit) * uStrength, 1.0);
  }`;

const GLOW_FRAG = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uColor; uniform float uStrength;
  varying vec3 vWN; varying vec3 vWP;
  void main() {
    vec3 n = normalize(vWN); vec3 v = normalize(cameraPosition - vWP);
    float f = pow(clamp(dot(-n, v) * 1.0 + 0.0, 0.0, 1.0), 3.2);
    float lit = smoothstep(-0.35, 0.5, dot(normalize(vWP), uSun));
    gl_FragColor = vec4(uColor * f * (0.1 + 0.9 * lit) * uStrength, 1.0);
  }`;

function buildSatellite(): { group: THREE.Group; wing: THREE.Object3D } {
  const g = new THREE.Group();
  const foil = new THREE.MeshPhongMaterial({ color: 0xc8a257, specular: 0xfff1c9, shininess: 70 });
  const body = new THREE.MeshPhongMaterial({ color: 0x8c93a0, specular: 0x666e7c, shininess: 40 });
  const dark = new THREE.MeshPhongMaterial({ color: 0x14181f, specular: 0x333b48, shininess: 60 });
  const white = new THREE.MeshPhongMaterial({ color: 0xdfe5ee, specular: 0x9aa3b2, shininess: 50 });

  // Bus. +z is nadir (towards Earth), +y is north (orbit normal), +x is along-track.
  const bus = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.4, 0.5), foil); g.add(bus);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.52), body); frame.position.y = 0.2; g.add(frame);
  const frame2 = frame.clone(); frame2.position.y = -0.2; g.add(frame2);

  // Earth-facing imager: a boxy telescope with a baffled aperture, the satellite's reason to exist.
  const imager = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.2), body); imager.position.set(0, 0, 0.35); g.add(imager);
  const baffle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 24, 1, true), dark); baffle.rotation.x = Math.PI / 2; baffle.position.set(0, 0, 0.52); g.add(baffle);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.1, 24), new THREE.MeshBasicMaterial({ color: 0x0b2a3a })); lens.position.set(0, 0, 0.456); g.add(lens);
  const aperture = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.108, 32), new THREE.MeshBasicMaterial({ color: 0x62c9e8 })); aperture.position.set(0, 0, 0.58); g.add(aperture);

  // Anti-nadir: communications dish on a short mast.
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), body); mast.rotation.x = Math.PI / 2; mast.position.set(0.1, 0.08, -0.36); g.add(mast);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 10, 0, Math.PI * 2, 0, 0.95), white); dish.rotation.x = Math.PI / 2; dish.position.set(0.1, 0.08, -0.5); (dish.material as THREE.MeshPhongMaterial).side = THREE.DoubleSide; g.add(dish);
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), dark); feed.rotation.x = Math.PI / 2; feed.position.set(0.1, 0.08, -0.4); g.add(feed);

  // Single solar wing on the north side, sun-tracking (the real GOES-R / INSAT-3D arrangement), and a short boom opposite.
  const yoke = new THREE.Object3D(); yoke.position.set(0, 0.22, 0); g.add(yoke);
  const mastN = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 10), body); mastN.position.y = 0.15; yoke.add(mastN);
  const wing = new THREE.Object3D(); wing.position.y = 0.3; yoke.add(wing);
  const panelMat = new THREE.MeshPhongMaterial({ map: panelTexture(), specular: 0x6e86b5, shininess: 80, side: THREE.DoubleSide });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.15, 0.014), panelMat); panel.position.y = 0.6; wing.add(panel);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.016, 0.02), body); rail.position.y = 0.02; wing.add(rail);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 8), body); boom.position.set(0, -0.45, 0); g.add(boom);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), dark); mag.position.set(0, -0.72, 0); g.add(mag);
  g.userData.parts = { bus, imager, aperture };
  return { group: g, wing: yoke };
}

export async function createEarth(opts: SceneOptions): Promise<SceneHandle> {
  const { canvas, context, lowPower, reducedMotion } = opts;
  const renderer = new THREE.WebGLRenderer({ canvas, context });   // the context is opaque (alpha: false): additive atmosphere shells must not punch black holes in an alpha canvas
  const maxDpr = lowPower ? 1.6 : 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x04060a, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);

  const sun = new THREE.DirectionalLight(0xfff4e4, 3.1); sun.position.copy(SUN).multiplyScalar(30); scene.add(sun);
  scene.add(new THREE.AmbientLight(0x1b2f55, 0.55));
  scene.add(new THREE.HemisphereLight(0x5b86c8, 0x07090d, 0.35));

  // Stars: a distant shell, so camera movement gives gentle parallax against the globe.
  {
    const n = lowPower ? 700 : 1500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    let seed = 7;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < n; i++) {
      const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = 120 + rnd() * 40, s = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * s * r; pos[i * 3 + 1] = u * r; pos[i * 3 + 2] = Math.sin(a) * s * r;
      const b = 0.35 + Math.pow(rnd(), 3) * 0.65, tint = rnd();
      col[i * 3] = b * (0.85 + 0.15 * tint); col[i * 3 + 1] = b * 0.95; col[i * 3 + 2] = b * (1.0 - 0.1 * tint);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false })));
  }

  const tilt = new THREE.Group(); tilt.rotation.z = AXIAL_TILT; scene.add(tilt);
  const spin = new THREE.Group(); tilt.add(spin);

  // Earth surface.
  const surfaceUrl = `${opts.textureBase}/blue-marble-${lowPower ? 1024 : 2048}.jpg`;
  const surface = await loadTexture(surfaceUrl);
  surface.colorSpace = THREE.SRGBColorSpace; surface.anisotropy = lowPower ? 2 : 8;
  const mask = new THREE.CanvasTexture(oceanMask(surface.image as CanvasImageSource, 512, 256));
  const seg = lowPower ? [72, 48] : [128, 80];
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, seg[0], seg[1]),
    new THREE.MeshPhongMaterial({ map: surface, specularMap: mask, specular: new THREE.Color(0x587290), shininess: 42, color: 0xffffff }),
  );
  spin.add(earth);

  // Clouds, painted progressively. The sphere is a hair larger than the surface.
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xf1f5fb, transparent: true, opacity: 0, depthWrite: false });
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.011, lowPower ? 64 : 96, lowPower ? 40 : 64), cloudMat);
  spin.add(clouds);
  let cloudsReady = false, cloudFade = 0;
  const [cw, ch] = lowPower ? [768, 384] : [1536, 768];
  const stopClouds = paintClouds(cw, ch, (c) => {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    cloudMat.map = t; cloudMat.needsUpdate = true; cloudsReady = true; canvas.dataset.clouds = "ready"; if (!running) renderOnce();
  });

  // Atmosphere: an inner rim on the globe and an outer glow shell.
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(1.016, 64, 48),
    new THREE.ShaderMaterial({ vertexShader: ATMOS_VERT, fragmentShader: RIM_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      uniforms: { uSun: { value: SUN }, uColor: { value: new THREE.Color(0x66b8ff) }, uPower: { value: 3.4 }, uStrength: { value: 1.35 } } }),
  );
  tilt.add(rim);
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(1.2, 64, 48),
    new THREE.ShaderMaterial({ vertexShader: ATMOS_VERT, fragmentShader: GLOW_FRAG, side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      uniforms: { uSun: { value: SUN }, uColor: { value: new THREE.Color(0x3d86e6) }, uStrength: { value: 1.25 } } }),
  );
  tilt.add(glow);

  // Orbit path, plus a brighter trail behind the satellite.
  const ringPts: number[] = [];
  const RING_N = 256;
  for (let i = 0; i < RING_N; i++) { const a = (i / RING_N) * Math.PI * 2; ringPts.push(Math.cos(a) * ORBIT_R, 0, Math.sin(a) * ORBIT_R); }
  const ringGeo = new THREE.BufferGeometry(); ringGeo.setAttribute("position", new THREE.Float32BufferAttribute(ringPts, 3));
  const ring = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: 0x62c9e8, transparent: true, opacity: 0.2, depthWrite: false }));
  tilt.add(ring);
  const TRAIL_N = 72, trailPos = new Float32Array(TRAIL_N * 3), trailCol = new Float32Array(TRAIL_N * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3)); trailGeo.setAttribute("color", new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  trail.frustumCulled = false; tilt.add(trail);

  // Satellite, fixed over one longitude: it shares the Earth's spin angle.
  const phi0 = (0.5 + SAT_LON_DEG / 360) * Math.PI * 2;
  const dir0 = new THREE.Vector3(-Math.cos(phi0), 0, Math.sin(phi0));      // lon direction before spin
  const az0 = Math.atan2(dir0.x, dir0.z);
  const portrait = window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
  const TARGET_AZ = THREE.MathUtils.degToRad(portrait ? -6 : -38);       // where it starts on its (slow) arc across the frame
  const spin0 = TARGET_AZ - az0;
  const pivot = new THREE.Group(); tilt.add(pivot);
  const sat = buildSatellite();
  const SAT_SCALE = lowPower ? 0.3 : 0.25;
  sat.group.scale.setScalar(SAT_SCALE);
  sat.group.position.copy(dir0).multiplyScalar(ORBIT_R);
  sat.group.rotation.y = Math.atan2(-sat.group.position.x, -sat.group.position.z);   // +z (imager) faces the Earth
  pivot.add(sat.group);

  // Observation footprint on the surface beneath the satellite, and a faint view cone.
  const foot = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.104, 64), new THREE.MeshBasicMaterial({ color: 0x62c9e8, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  foot.position.copy(dir0).multiplyScalar(1.014); foot.lookAt(dir0.clone().multiplyScalar(3)); spin.add(foot);
  const coneLen = ORBIT_R - 1.0;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.108, coneLen, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0x62c9e8, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  {
    const mid = dir0.clone().multiplyScalar((ORBIT_R + 1.0) / 2);
    cone.position.copy(mid);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir0.clone().negate());   // cone apex (at +y) points at the satellite
    cone.scale.set(1, 1, 1);
  }
  pivot.add(cone);

  // ───────── frame loop ─────────
  const state = { spin: spin0, t: 0, scroll: { hero: 0, end: 0 } as ScrollState, intro: 0, w: 1, h: 1, aspect: 1 };
  let running = false, raf = 0, last = 0, frameCount = 0;
  const tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3();

  function place(dt: number) {
    if (!reducedMotion) { state.spin += SPIN_RATE * dt; state.t += dt; }
    spin.rotation.y = state.spin;
    clouds.rotation.y = reducedMotion ? 0.0 : state.t * 0.0035;
    pivot.rotation.y = state.spin;
    // Sun-tracking wing: turn the panel normal towards the Sun, expressed in the satellite's own frame.
    sat.group.getWorldQuaternion(tmpQ); tmpQ.invert();
    tmpV.copy(SUN).applyQuaternion(tmpQ);
    sat.wing.rotation.y = Math.atan2(tmpV.x, tmpV.z);
    // Trail: the arc just behind the satellite.
    const behind = (Math.PI * 2) * 0.2;
    const satAng = Math.atan2(dir0.z, dir0.x);
    for (let i = 0; i < TRAIL_N; i++) {
      const f = i / (TRAIL_N - 1);                          // 0 = tail, 1 = satellite
      // Rotating by +spin about y lowers a point's angle in the xz plane by `spin`, so "behind" is the larger angle.
      const a = satAng - state.spin + behind * (1 - f);
      trailPos[i * 3] = Math.cos(a) * ORBIT_R; trailPos[i * 3 + 1] = 0; trailPos[i * 3 + 2] = Math.sin(a) * ORBIT_R;
      const k = Math.pow(f, 2.2) * 0.85; trailCol[i * 3] = 0.25 * k; trailCol[i * 3 + 1] = 0.78 * k; trailCol[i * 3 + 2] = 0.91 * k;
    }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;

    // On a phone the whole scene is small, so the (schematic, already oversized) satellite is drawn a little larger.
    sat.group.scale.setScalar(SAT_SCALE * (state.aspect < 0.6 ? 1.4 : 1));
    // Camera from scroll.
    const F = frames(state.aspect);
    const intro = easeOutCubic(state.intro);
    let f = mixFrame(F.hero, F.mid, smoothstep(0, 1, state.scroll.hero));
    f = mixFrame(f, F.end, smoothstep(0, 1, state.scroll.end));
    const dist = f.dist * (1 + (1 - intro) * 0.28);
    const yaw = f.yaw + (1 - intro) * 0.35;
    camera.fov = f.fov; camera.updateProjectionMatrix();
    const cx = Math.sin(yaw) * Math.cos(f.elev) * dist, cy = Math.sin(f.elev) * dist, cz = Math.cos(yaw) * Math.cos(f.elev) * dist;
    camera.position.set(cx + f.target[0], cy + f.target[1], cz + f.target[2]);
    camera.up.set(Math.sin(f.roll), Math.cos(f.roll), 0);
    camera.lookAt(f.target[0], f.target[1], f.target[2]);
    cloudFade = cloudsReady ? Math.min(1, cloudFade + dt * 0.6) : 0;
    cloudMat.opacity = 0.86 * cloudFade;
    foot.material.opacity = 0.3 + 0.12 * Math.sin(state.t * 1.6);
  }

  function draw() {
    renderer.render(scene, camera);
    frameCount++;
    if (frameCount % 15 === 0) canvas.dataset.frames = String(frameCount);
  }

  function renderOnce() { place(0); draw(); }

  function loop(now: number) {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state.intro < 1) state.intro = Math.min(1, state.intro + dt / 2.4);
    place(dt); draw();
  }

  const api: SceneHandle = {
    setScroll(s) { state.scroll = s; if (!running) renderOnce(); },
    resize(w, h) {
      state.w = Math.max(1, w); state.h = Math.max(1, h); state.aspect = state.w / state.h;
      renderer.setSize(state.w, state.h, false);
      camera.aspect = state.aspect; camera.updateProjectionMatrix();
      if (!running) renderOnce();
    },
    setRunning(on) {
      if (on && !running && !reducedMotion) { running = true; last = performance.now(); raf = requestAnimationFrame(loop); }
      else if (!on && running) { running = false; cancelAnimationFrame(raf); }
      else if (on && reducedMotion) { state.intro = 1; renderOnce(); }
    },
    dispose() {
      running = false; cancelAnimationFrame(raf); stopClouds();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { const mm = x as THREE.MeshPhongMaterial; mm.map?.dispose(); mm.specularMap?.dispose(); x.dispose(); });
      });
      surface.dispose(); mask.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
  if (reducedMotion) state.intro = 1;
  return api;
}
