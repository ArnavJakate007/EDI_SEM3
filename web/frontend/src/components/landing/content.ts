export interface StoryCopy {
  eyebrow: string;
  headline: string;
  body: string;
}

export interface FeatureCopy {
  number: string;
  heading: string;
  body: string;
}

export const HERO_TITLE = "sattsr";
export const HERO_TAGLINE =
  "Raises the effective cadence of geostationary thermal imagery from 30 minutes to 15 and 7.5.";

export const PROBLEM: StoryCopy = {
  eyebrow: "The problem",
  headline: "A lot can happen in 30 minutes.",
  body:
    "Geostationary satellites image a given region only every 30 minutes. Fire, " +
    "cyclones, thunderstorms, floods, and fast land change — the kind that have hit " +
    "Nepal and Assam in recent years — move faster than that gap. By the time the " +
    "next real image arrives, the window to see what's unfolding has already closed.",
};

export const SOLUTION: StoryCopy = {
  eyebrow: "The solution",
  headline: "We fill the gap — honestly.",
  body:
    "sattsr synthesizes the frames between two real satellite observations, raising " +
    "effective cadence from 30 minutes to 15 or 7.5. Every synthetic frame is " +
    "explicitly flagged as synthetic — never presented as a real observation — and " +
    "carries a calibrated per-pixel confidence score, so what you're looking at is " +
    "always honest about what it is.",
};

// Provisional: the real feature copy will be supplied later and should replace this
// array wholesale. Nothing outside this file should need to change when it does.
export const FEATURES: FeatureCopy[] = [
  { number: "01", heading: "Denser monitoring, same satellite.",
    body: "No new sensor required: cadence goes from 30 → 15 → 7.5 minutes using only the two real frames already being captured." },
  { number: "02", heading: "Nothing fake passes as real.",
    body: "Every synthetic frame carries a `synthetic` flag enforced at the file-writer level — there is no code path that can emit an unmarked synthetic frame." },
  { number: "03", heading: "Confidence you can check.",
    body: "A per-pixel uncertainty estimate ships alongside every synthetic frame, calibrated to 0.125 K error against 59M+ held-out pixels." },
  { number: "04", heading: "Validated against real wind data.",
    body: "Interpolated frames are checked against NOAA's independently derived motion winds, not just image-similarity metrics." },
];

export const CTA_HEADLINE = "See it in motion.";
export const CTA_BUTTON_LABEL = "Enter the dashboard";
