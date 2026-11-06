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

export interface HeroStat {
  label: string;
  value: string;
}

export interface DisasterCard {
  place: string;
  caption: string;
}

export const HERO_TITLE = "sattsr";
export const HERO_TAGLINE =
  "Raises the effective cadence of geostationary thermal imagery from 30 minutes to 15 and 7.5.";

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

export const PROBLEM: StoryCopy = {
  eyebrow: "The problem",
  headline: "A lot can happen in 30 minutes.",
  body:
    "Geostationary satellites image a given region only every 30 minutes. Fire, " +
    "cyclones, thunderstorms, floods, and fast land change — the kind that have hit " +
    "Nepal and Assam in recent years — move faster than that gap. By the time the " +
    "next real image arrives, the window to see what's unfolding has already closed.",
};

export const DISASTER_INTRO: StoryCopy = {
  eyebrow: "Why this matters now",
  headline: "This isn't hypothetical.",
  body:
    "Nepal's glacial lake outburst floods, Assam's monsoon flooding, and Himachal " +
    "Pradesh's landslides are recurring, well-documented events, not edge cases. All " +
    "three move on timescales of minutes to hours. A geostationary satellite checking " +
    "in every 30 minutes can miss the shape of the event entirely, not just a few " +
    "frames of it.",
};

// Real event photos (see components/landing/DisasterStory.tsx for the image imports,
// matched to these by index) -- not stock or illustrative images.
export const DISASTER_CARDS: DisasterCard[] = [
  { place: "Nepal", caption: "Flash flooding and debris flow can engulf a town faster than a 30-minute check-in can catch." },
  { place: "Assam", caption: "Monsoon river flooding: recurring, seasonal, and slow to recede once it arrives." },
  { place: "Himachal Pradesh", caption: "Landslides triggered by heavy rain move in minutes, with no warning frame in between." },
];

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
  { number: "03", heading: "Confidence you can check, validated against real winds.",
    body: "A per-pixel uncertainty estimate ships with every synthetic frame, calibrated to 0.125 K error against 59M+ held-out pixels, and checked against NOAA's independently derived motion winds." },
];

export const CTA_HEADLINE = "See it in motion.";
export const CTA_BUTTON_LABEL = "Enter the dashboard";
