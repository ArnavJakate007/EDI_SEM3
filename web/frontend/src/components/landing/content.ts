export interface StoryCopy {
  eyebrow: string;
  headline: string;
  body: string;
}

export interface HeroStat {
  label: string;
  value: string;
}

export interface RegionExample {
  number: string;
  place: string;
  label: string;
  description: string;
}

export const HERO_TITLE = "sattsr";
export const HERO_HEADLINE = "The atmosphere never stops moving.";
export const HERO_TAGLINE =
  "SATTSR reconstructs the missing moments between geostationary thermal satellite observations.";

export const HERO_STATS: HeroStat[] = [
  { label: "Cadence", value: "30 → 7.5 min" },
  { label: "Parameters", value: "1.1M" },
  { label: "Calib. error", value: "0.125 K" },
];

// Real model output, not India coverage: INSAT-3DR/3DS ingestion is still blocked on
// MOSDAC access (0 frames, see context.md). Labelled honestly rather than claimed as
// India imagery — swap in real INSAT frames once that access lands.
export const HERO_SAMPLE_CAPTION_REAL = "GOES-19 thermal-IR — real observation";
// Procedurally generated, stylised after the real GOES-19 frames. Not real satellite
// data. Swap for a real INSAT-3DR/3DS frame once MOSDAC access lands.
export const HERO_SAMPLE_CAPTION_ILLUSTRATIVE = "India coverage — illustrative, pending real INSAT data";

// ---------------------------------------------------------- featured research
export const FEATURED_RESEARCH_INTRO = {
  eyebrow: "Featured research",
  headline: "When the next observation arrives, the event may have already changed.",
};

// The baseline geostationary revisit gap sattsr is built to shrink (see HERO_STATS:
// "30 → 7.5 min"). A conceptual strip, not a real frame pair -- the real pair with
// timestamps is OBSERVATION_GAP below.
export const REVISIT_STRIP = {
  a: "Observation A",
  gapLabel: "30 minutes",
  b: "Observation B",
};

// Real event photos (see components/landing/DisasterStory.tsx for the image imports).
// Ground-level photography, not satellite imagery -- see GROUND_PHOTO_DISCLAIMER.
export const REGION_EXAMPLES: RegionExample[] = [
  {
    number: "01",
    place: "Nepal",
    label: "Glacial outburst flooding & debris flow",
    description: "Mountain settlements and river systems transformed within hours.",
  },
  {
    number: "02",
    place: "Assam",
    label: "Monsoon-driven river flooding",
    description: "Seasonal inundation spreading across a wide floodplain.",
  },
];

export const GROUND_PHOTO_DISCLAIMER =
  "Ground-level photographs, not satellite imagery or model output — they establish why " +
  "temporal resolution matters, not evidence of sattsr's performance.";

// ---------------------------------------------------------- the observation gap
// A real pair from the RECONSTRUCTION_DEMO triplet: frames[0] and frames[2], both
// Observed, 10 minutes apart. The synthetic frame between them is deliberately not
// shown here -- that reveal belongs to the next section.
export const OBSERVATION_GAP: StoryCopy = {
  eyebrow: "The observation gap",
  headline: "Between these two real frames, ten minutes of weather went unseen.",
  body: "Geostationary sensors observe on a fixed schedule. Whatever happens between passes isn't directly observed.",
};
export const OBSERVATION_GAP_LABEL = "10 min · not observed";

// ------------------------------------------------------- reconstruction demo
// A real triplet from runs/demo-post (sensor goes19, 10-min input -> 5-min
// output cadence): index 0 and 2 are real observations, index 1 is the
// model's synthetic interpolation between them. Not illustrative -- an
// actual inference run's output, frames in assets/landing/recon-t{0,1,2}.jpg.
export interface ReconFrame {
  timestamp: string;
  classification: "Observed" | "Synthetic";
}

export const RECONSTRUCTION_DEMO = {
  eyebrow: "The reconstruction, not a mockup",
  headline: "We fill the gap. Not the truth.",
  body: "An actual inference run. Scrub through it.",
  sensor: "GOES-19",
  frames: [
    { timestamp: "2025-01-05 00:00:20 UTC", classification: "Observed" },
    { timestamp: "2025-01-05 00:05:20 UTC", classification: "Synthetic" },
    { timestamp: "2025-01-05 00:10:20 UTC", classification: "Observed" },
  ] satisfies ReconFrame[],
};

// Real input range the model is trained and normalised on (see ARCHITECTURE_STATS).
// A legend for the brightness-temperature imagery, not a fabricated overlay.
export const THERMAL_LEGEND = {
  min: "180 K",
  max: "330 K",
  label: "Brightness temperature",
};

// A real holdout frame: this observation was withheld from the model during
// inference and used only afterward to check the reconstruction against it.
// Same run and timestamp the live uncertainty heatmap in Evidence uses.
export const HOLDOUT_COMPARE = {
  eyebrow: "Model vs. the held-out truth",
  runId: "goes19-variance",
  frameIndex: 1,
  timestamp: "2025-01-05 00:10:20 UTC",
  modelLabel: "sattsr reconstruction",
  truthLabel: "held-out truth",
  note:
    "This observation was withheld from the model and used only to check the reconstruction " +
    "against it afterward. Drag to compare.",
};

// -------------------------------------------------------------- architecture
export interface ArchNode {
  id: string;
  title: string;
  detail: string;
}

export const ARCHITECTURE_INTRO: StoryCopy = {
  eyebrow: "Inside the model",
  headline: "Not just interpolation. A measured reconstruction pipeline.",
  body: "Click a stage to see what it actually does.",
};

export const ARCHITECTURE_NODES: ArchNode[] = [
  { id: "input", title: "Input observations",
    detail: "I₀ and I₂ — single-channel brightness temperature, normalised from 180–330 K onto [0,1]." },
  { id: "flow", title: "Farnebäck optical flow",
    detail: "Classical dense motion estimation — deliberately not a learned flow network. Replacing it with a learned RAFT-lite estimator measured worse, not better (see Research)." },
  { id: "ifnet", title: "IFNet",
    detail: "RIFE-style coarse-to-fine fusion at scales [4, 2, 1], 64 channels, 4 ResBlocks per block — about 86% of the model's parameters." },
  { id: "refine", title: "RefineNet",
    detail: "Bounded residual correction: a small U-Net, 1 ResBlock, 2 levels, correcting IFNet's output rather than replacing it." },
  { id: "output", title: "Reconstructed frame",
    detail: "The interpolated brightness temperature, always written with an explicit synthetic=1 flag — never emitted unmarked." },
];

export const ARCHITECTURE_VARIANCE_NODE: ArchNode = {
  id: "variance",
  title: "VarianceHead — optional branch",
  detail: "Per-pixel log-variance, trained by Gaussian NLL. Not every shipping configuration includes it — shown here as an optional branch, not a mandatory stage.",
};

export const ARCHITECTURE_STATS: HeroStat[] = [
  { label: "Parameters", value: "1,126,544" },
  { label: "IFNet share", value: "~86%" },
  { label: "Input range", value: "180–330 K" },
];

// ------------------------------------------------------------------ evidence
export const EVIDENCE_INTRO: StoryCopy = {
  eyebrow: "The evidence",
  headline: "An impressive image isn't proof.",
  body: "Four chapters: reconstruction performance, model efficiency, uncertainty, and independent validation.",
};

export const H1PRIME_RESULTS = [
  { seed: "Seed 1337", value: "+0.075 K" },
  { seed: "Seed 2024", value: "+0.076 K" },
  { seed: "Seed 7", value: "+0.079 K" },
];

export const H1PRIME_NOTE =
  "Reported out-of-sample MAE improvement over Farnebäck, not absolute model MAE. All three seeds' " +
  "intervals clear of zero, 9/10 weeks each. Pre-registered before the mesoscale fetch finished and " +
  "before any test day was scored.";

export const EFFICIENCY_RESULT = {
  headline: "1.13M",
  sub: "parameters in the shipping configuration",
  ablation: "Width ablation: 64 → 32 channels, −64% parameters.",
  // Numeric values behind the gauge in Evidence's efficiency module -- same
  // figures as `ablation`, parsed once here rather than re-derived from text.
  measuredDelta: 0.0052,
  measuredDeltaLabel: "+0.0052 K",
  nonInferiorityMargin: 0.0192,
  nonInferiorityMarginLabel: "0.0192 K",
};

export const UNCERTAINTY_RESULT = {
  calibrationError: "0.125 K",
  zSpread: "1.036",
  // Numeric scale for Evidence's z-spread gauge: ideal calibration = 1.0.
  zSpreadValue: 1.036,
  zSpreadIdeal: 1.0,
  zSpreadDomain: [0.8, 1.3] as [number, number],
  pixelCount: "59,062,500 held-out pixels",
  note: "Existing reported calibration result, pending its clean-split rerun (pre-registered; the current figure predates the clean split).",
};

export const WIND_VALIDATION_STEPS = [
  "Observed-pair motion winds",
  "Model-frame motion winds",
  "Held-out-observation motion winds",
  "NOAA operational reference winds (ABI-L2-DMW)",
];

export const WIND_VALIDATION_NOTE =
  "A concept, not a displayed score: this compares winds tracked three ways against NOAA's independently " +
  "derived operational product. The README documents the workflow; no validation numbers are invented here.";

// ----------------------------------------------------------- research findings
export interface ResearchFinding {
  id: string;
  question: string;
  status: "accepted" | "rejected" | "incomplete" | "mixed";
  hypothesis: string;
  setup: string;
  result: string;
  interpretation: string;
  doc: string;
}

export const RESEARCH_INTRO: StoryCopy = {
  eyebrow: "Beyond the numbers",
  headline: "Science is also knowing what didn't work.",
  body: "Select a finding.",
};

export const RESEARCH_FINDINGS: ResearchFinding[] = [
  {
    id: "h1-split",
    question: "Does the model beat Farnebäck on brightness-temperature error, out of sample?",
    status: "mixed",
    hypothesis: "H1: yes, on the original 10-minute test split.",
    setup: "Pre-registered decision rule, 3 seeds, paired by split.",
    result: "H1 REJECTED on the 10-minute split (1 of 3 seeds met the rule). H1′, the confirmatory " +
      "replication on 10 mesoscale test days spanning four seasons, was ACCEPTED 3 of 3.",
    interpretation: "Both results stand in the record. The honest reading: the effect is real but small " +
      "relative to the 10-minute split's noise, and the confirmatory test had more statistical power.",
    doc: "docs/test-result.md, docs/h1prime-result.md",
  },
  {
    id: "flow-source",
    question: "Does a learned optical-flow estimator (RAFT-lite) beat classical Farnebäck flow?",
    status: "accepted",
    hypothesis: "A learned estimator should better capture atmospheric motion.",
    setup: "Three seeds, paired comparison on both the 10-minute and mesoscale splits.",
    result: "Classical Farnebäck won: +1.24 dB (10-minute split), +1.05 dB (mesoscale), all seeds positive.",
    interpretation: "A replication, not a discovery — the classical-over-learned finding holds on a " +
      "different sensor than the prior work it echoes.",
    doc: "docs/test-result.md, docs/h1prime-result.md",
  },
  {
    id: "tvl1",
    question: "Is TV-L1 flow (what WR-Net used) a better baseline than Farnebäck?",
    status: "rejected",
    hypothesis: "TV-L1's smoothness prior should help on this data.",
    setup: "Same paired design as the primary flow-source comparison.",
    result: "Worse than both Farnebäck (0.95 K MAE) and linear interpolation (1.57 K), at 1.87 K MAE.",
    interpretation: "A real negative result, kept rather than buried — interesting precisely because " +
      "TV-L1 is what the closest prior work used.",
    doc: "docs/tvl1-baseline-result.md",
  },
  {
    id: "physics-gates",
    question: "Do simple physical models predict the brightness-temperature curvature between frames?",
    status: "rejected",
    hypothesis: "G2/G2b/G3: a constant-rate or tropopause-relaxation model should fit the data.",
    setup: "Three pre-registered physics gates, each with a decision rule fixed before scoring.",
    result: "All rejected or inert: G2's source term is inert (determined by endpoints); G2b's curvature " +
      "predictability r=0.487 against a 0.999 ceiling; G3's tropopause-relaxation r=0.311, worse than a " +
      "naive rate difference.",
    interpretation: "Negative results from a deliberate search for physical structure, not an afterthought.",
    doc: "docs/g2-result.md, docs/g2-predictability.md, docs/g3-result.md",
  },
  {
    id: "g4-multispectral",
    question: "Does multi-spectral input improve curvature predictability?",
    status: "incomplete",
    hypothesis: "A CNN probe over multiple channels should beat a linear baseline.",
    setup: "Linear arm plus a deciding CNN arm.",
    result: "Incomplete: the linear arm ran (r 0.373→0.390); the deciding CNN arm never did.",
    interpretation: "Open work, not a finding — listed honestly rather than implied as settled.",
    doc: "docs/g4-result.md",
  },
];

export interface Limitation {
  number: string;
  title: string;
  explanation: string;
  status: string;
  doc: string;
}

export const LIMITATIONS_INTRO: StoryCopy = {
  eyebrow: "Mission boundary",
  headline: "What we know. What remains unknown.",
  body: "A research-status matrix, not a footnote disclaimer.",
};

export const LIMITATIONS: Limitation[] = [
  {
    number: "01",
    title: "Synthetic frames are not actual observations.",
    explanation:
      "Every interpolated frame is written with an explicit synthetic=1 flag, enforced at the single " +
      "file-writer every product passes through — there is no code path that emits an unmarked " +
      "synthetic frame. It is decision-support augmentation, never a substitute for a measurement.",
    status: "Enforced structurally",
    doc: "src/sattsr/io/writer.py, docs/invention-disclosure.md",
  },
  {
    number: "02",
    title: "A denser output cadence does not, by itself, prove better reconstruction.",
    explanation:
      "A higher synthetic frame rate says nothing about whether the interpolated content is accurate. " +
      "That claim rests on the H1′ MAE comparison and the calibration result, not on cadence alone.",
    status: "Design principle",
    doc: "context.md §8",
  },
  {
    number: "03",
    title: "INSAT/India validation is not complete.",
    explanation:
      "Real INSAT-3DR/3DS frames have not been ingested; the data order is blocked on MOSDAC access " +
      "(0 frames to date). The India-coverage imagery shown elsewhere on this page is explicitly " +
      "labelled illustrative for exactly this reason.",
    status: "Blocked — external dependency",
    doc: "context.md §6 (Open work)",
  },
  {
    number: "04",
    title: "The original H1 result remains rejected.",
    explanation:
      "On the 10-minute test split, H1 was rejected (1 of 3 seeds met the pre-registered rule). The " +
      "confirmatory H1′ replication on mesoscale data was separately accepted 3 of 3 — that does not " +
      "erase the H1 rejection. Both results stand in the record.",
    status: "H1 rejected · H1′ accepted (separate pre-registration)",
    doc: "docs/test-result.md, docs/h1prime-result.md",
  },
];

export const FOOTER_DESCRIPTION =
  "Temporal super-resolution of geostationary thermal-infrared satellite imagery — a research " +
  "pipeline, not a finished product. Synthetic frames are decision-support augmentation, never a " +
  "substitute for a real observation.";
export const FOOTER_STATUS = "934 tests passing · updated 2026-11-06";
export const FOOTER_ACKNOWLEDGEMENTS =
  "Training data: NOAA GOES-19 (public). Earth texture: NASA Blue Marble, via three.js's example assets.";

export const CTA_HEADLINE = "The best way to understand it is to examine the reconstruction.";
export const CTA_BODY =
  "Explore real satellite sequences, inspect reconstructed frames, compare holdout observations, " +
  "and examine the model's uncertainty estimates.";
export const CTA_BUTTON_LABEL = "Launch the dashboard";
export const CTA_SECONDARY_LABEL = "Explore the repository";
