export interface StoryCopy {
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

// The hero's dominant image is illustrative Earth photography establishing
// visual context -- NASA's "Blue Marble" (Apollo 17, AS17-148-22727, 1972,
// public domain). It is explicitly NOT a SATTSR observation, reconstruction
// or held-out reference: real GOES-19 thermal-IR imagery (the actual
// research evidence) appears later, in the observation-gap figure and the
// live uncertainty heatmap, both pulling real data from this project's own
// runs. Mixing the two categories on the hero would misrepresent a stock
// photo as model evidence.
export const HERO_IMAGE_CREDIT = "Earth from Apollo 17 (1972), turning on NASA's Blue Marble cloud map (2002), both NASA, public domain — illustrative, not a SATTSR observation";
export const HERO_CTA_LABEL = "Explore the reconstruction";

// ---------------------------------------------------------- featured research
export const FEATURED_RESEARCH_INTRO = {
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

// ------------------------------------------------------------- orbit to Fani
// A real reconstruction, not an illustration: runs/insat-cyclone-fani, INSAT-3DR
// thermal infrared, checkpoint insat_v4_s1337, whose frozen split keeps 2 May 2019
// in test. The model was given 04:15 and 05:15; INSAT's own 04:45 scan was held
// back and scores its 04:45 frame. Each step states a fact that holds without the
// motion, because phones, reduced motion and no-JS read it as a still page.
export interface OrbitStep {
  id: string;
  title: string;
  text: string;
}

export const ORBIT_HEADLINE = "Orbit to Fani";
export const ORBIT_STEPS: OrbitStep[] = [
  { id: "bay", title: "The Bay of Bengal", text: "Cyclone Fani, 2 May 2019, a day before landfall in Odisha." },
  { id: "satellite", title: "INSAT-3DR, over 74°E", text: "It scans this region every 30 minutes." },
  { id: "frames", title: "04:15, 04:45, 05:15", text: "The model got the outer two and reconstructed the middle one." },
  { id: "track", title: "Fani's track", text: "IMD's best track, 27 April to landfall on 3 May." },
];
export const ORBIT_FRAMES = [
  {
    key: "a", label: "Observed", time: "04:15 UTC", dateTime: "2019-05-02T04:15Z", synthetic: false,
    alt: "INSAT-3DR thermal infrared, the coldest cloud in magenta: Fani's cloud shield and eye over the western Bay of Bengal, a band of storms trailing to the south-east.",
  },
  {
    key: "b", label: "Synthetic", time: "04:45 UTC", dateTime: "2019-05-02T04:45Z", synthetic: true,
    alt: "The frame sattsr reconstructed for 04:45: the same cloud shield, eye and trailing band, with smoother edges than the scans either side of it.",
  },
  {
    key: "c", label: "Observed", time: "05:15 UTC", dateTime: "2019-05-02T05:15Z", synthetic: false,
    alt: "INSAT-3DR thermal infrared at 05:15: the same storm, its band still trailing to the south-east.",
  },
];
export const ORBIT_CREDIT = "Track: IBTrACS, NOAA NCEI. Globe: NASA Blue Marble, illustrative.";

// The same run's frame 10 (04:45), full 560 x 320 grid, beside the scan INSAT made
// at that minute. The errors are that frame's MAE in validation.json (model
// 4.3198 K, Farnebäck 4.4261 K); "8 of 9" counts its held-out frames where the
// model's error is the lower, by MAE and by PSNR alike.
export const FANI_COMPARE = {
  headline: "INSAT scanned at 04:45 too. The model never saw it.",
  alt: "Cyclone Fani at 04:45 UTC on 2 May 2019. Left of the divider, sattsr's synthetic frame; right of it, INSAT-3DR's own scan.",
  syntheticLabel: "Synthetic, sattsr",
  observedLabel: "Observed, INSAT-3DR",
  errorTitle: "Mean absolute error at 04:45",
  errors: [
    { label: "sattsr", value: "4.32 K" },
    { label: "Farnebäck optical flow", value: "4.43 K" },
  ],
  note: "One storm, one day: sattsr was closer on 8 of 9 held-out frames.",
  linkLabel: "Open this frame in the dashboard",
  href: "/dashboard?run=insat-cyclone-fani&frame=10",
};

// ---------------------------------------------------------- the observation gap
// A real pair from runs/demo-post (sensor goes19), both Observed, 10 minutes
// apart. A synthetic frame exists between them (the model's actual output),
// but it isn't shown on the landing page at all -- the interactive
// reconstruction experience (scrubbing, playback, original/interpolated
// switching) lives in the dashboard, not as a second video player here.
export const OBSERVATION_GAP: StoryCopy = {
  headline: "Between these two real frames, ten minutes of weather went unseen.",
  body: "Geostationary sensors observe on a fixed schedule. Whatever happens between passes isn't directly observed.",
};
export const OBSERVATION_GAP_LABEL = "10 minutes not observed";
export const OBSERVATION_GAP_FRAMES = {
  a: { timestamp: "2025-01-05 00:00:20 UTC" },
  b: { timestamp: "2025-01-05 00:10:20 UTC" },
};

// -------------------------------------------------------------- architecture
export interface ArchNode {
  id: string;
  title: string;
  detail: string;
}

export const ARCHITECTURE_INTRO: StoryCopy = {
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
  "A concept, not a score: winds tracked three ways, set against NOAA's own operational product. " +
  "The README documents the workflow.";

// ----------------------------------------------------------- research findings
export interface ResearchFinding {
  id: string;
  question: string;
  status: "accepted" | "rejected" | "incomplete" | "mixed";
  setup: string;
  result: string;
  interpretation: string;
  doc: string;
}

export const RESEARCH_INTRO: StoryCopy = {
  headline: "Science is also knowing what didn't work.",
  body: "Select a finding.",
};

// The five questions and the one open answer share a screen, so together they stay
// under about 80 words. Each question is put the way its verdict was reached: the
// second hypothesis accepted was that classical flow wins.
export const RESEARCH_FINDINGS: ResearchFinding[] = [
  {
    id: "h1-split",
    question: "Does the model beat Farnebäck?",
    status: "mixed",
    setup: "Pre-registered rule, three seeds, paired by split.",
    result: "H1 rejected on the 10-minute split, 1 of 3 seeds. H1′ accepted on ten mesoscale days, 3 of 3.",
    interpretation: "Real, but small beside that split's noise.",
    doc: "docs/test-result.md, docs/h1prime-result.md",
  },
  {
    id: "flow-source",
    question: "Does classical flow beat a learned estimator?",
    status: "accepted",
    setup: "Farnebäck against RAFT-lite, three seeds, both splits.",
    result: "Farnebäck led by 1.24 dB on the 10-minute split and 1.05 dB on mesoscale, every seed positive.",
    interpretation: "A replication on a different sensor.",
    doc: "docs/test-result.md, docs/h1prime-result.md",
  },
  {
    id: "tvl1",
    question: "Is TV-L1 a better baseline than Farnebäck?",
    status: "rejected",
    setup: "The same paired design.",
    result: "Worse than both: 1.87 K MAE, against 0.95 K for Farnebäck and 1.57 K for linear interpolation.",
    interpretation: "Kept because the closest prior work used it.",
    doc: "docs/tvl1-baseline-result.md",
  },
  {
    id: "physics-gates",
    question: "Does simple physics predict change between frames?",
    status: "rejected",
    setup: "Pre-registered gates, rules fixed before scoring.",
    result: "Tropopause relaxation reached r=0.311, below a naive rate difference at 0.372. A small CNN reached 0.487 of a possible 0.999.",
    interpretation: "Physics failed clearly; the CNN missed its 0.6 bar.",
    doc: "docs/g3-result.md, docs/g2-predictability.md",
  },
  {
    id: "g4-multispectral",
    question: "Does multi-spectral input predict change better?",
    status: "incomplete",
    setup: "A linear arm, then a deciding CNN arm.",
    result: "The linear arm ran, r 0.373 to 0.390. The CNN arm never did.",
    interpretation: "Open work, not a finding.",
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

// One screen, so about 80 words in all, the closed explanations included: each row
// is a claim, the one fact behind it, and where that is written down.
export const LIMITATIONS_INTRO = {
  headline: "What we know. What remains unknown.",
};

export const LIMITATIONS: Limitation[] = [
  {
    number: "01",
    title: "Synthetic frames are not observations.",
    explanation: "Every one is written with synthetic=1.",
    status: "Enforced in code",
    doc: "src/sattsr/io/writer.py",
  },
  {
    number: "02",
    title: "More frames do not prove accuracy.",
    explanation: "Held-out error does that, not cadence.",
    status: "Design principle",
    doc: "docs/h1prime-result.md",
  },
  {
    number: "03",
    title: "INSAT tests span ten days per seed.",
    explanation: "All three seeds beat Farnebäck; the intervals are indicative.",
    status: "Small sample",
    doc: "docs/insat-multiseed-result.md",
  },
  {
    number: "04",
    title: "The original H1 result stays rejected.",
    explanation: "One of three seeds passed; H1′ stands separately.",
    status: "H1 rejected, H1′ accepted",
    doc: "docs/test-result.md",
  },
];

export const FOOTER_DESCRIPTION =
  "Temporal super-resolution of geostationary thermal-infrared satellite imagery — a research " +
  "pipeline, not a finished product. Synthetic frames are decision-support augmentation, never a " +
  "substitute for a real observation.";
export const FOOTER_STATUS = "934 tests passing · updated 2026-11-06";
export const FOOTER_ACKNOWLEDGEMENTS =
  "Trained on NOAA GOES-19 and INSAT-3DR (MOSDAC). Every thermal-infrared image here is a real observation " +
  "or this project's own model output. The Earth photographs are NASA's, illustrative.";

export const CTA_HEADLINE = "The best way to understand it is to examine the reconstruction.";
export const CTA_BODY =
  "Explore real satellite sequences, inspect reconstructed frames, compare holdout observations, " +
  "and examine the model's uncertainty estimates.";
export const CTA_BUTTON_LABEL = "Launch the dashboard";
export const CTA_SECONDARY_LABEL = "Explore the repository";
export const CTA_IMAGE_CREDIT = "Earthrise, Apollo 8, NASA (1968, public domain) — illustrative, not a SATTSR observation";
