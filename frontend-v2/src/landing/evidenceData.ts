// The project's own recorded results, transcribed from its written result files. NOTHING here is computed
// by this app or by the demo provider. Each row names the file it came from, so a reader (or the backend
// owner) can check it. If a figure changes in the docs, change it here and the tests will say what moved.
//
// Sign convention (the project's): positive margin = the model is better than the comparator.
// Intervals are percentile block bootstraps over whole days / ISO weeks. The docs call them "indicative
// spreads, not calibrated 95% intervals", and the page repeats that.

export type SeedMargin = { seed: number; margin: number; lo: number; hi: number };

export type Experiment = {
  id: string;
  label: string;
  sensor: string;
  setting: string;
  blocks: string;
  /** What the pre-registered rule asked for. */
  rule: string;
  verdict: "accepted" | "rejected";
  verdictText: string;
  source: string;
  /** MAE margin over Farnebäck in kelvin, per seed. */
  seeds: SeedMargin[];
};

export const EXPERIMENTS: Experiment[] = [
  {
    id: "h1prime",
    label: "GOES-19 · 1-minute mesoscale",
    sensor: "GOES-19",
    setting: "10-minute task on held-out mesoscale days spanning all four seasons",
    blocks: "10 blocks per seed",
    rule: "MAE and RMSE intervals clear of zero in at least 2 of 3 seeds",
    verdict: "accepted",
    verdictText: "Accepted, 3 of 3 seeds",
    source: "docs/h1prime-result.md",
    seeds: [
      { seed: 1337, margin: 0.075, lo: 0.044, hi: 0.104 },
      { seed: 2024, margin: 0.076, lo: 0.046, hi: 0.105 },
      { seed: 7, margin: 0.079, lo: 0.049, hi: 0.107 },
    ],
  },
  {
    id: "h1insat",
    label: "INSAT-3DR/3DS · fine-tuned",
    sensor: "INSAT-3DR/3DS",
    setting: "30-minute imagery over the Indian Ocean basin, held-out days",
    blocks: "10 days per seed",
    rule: "MAE and RMSE intervals clear of zero in at least 2 of 3 seeds",
    verdict: "accepted",
    verdictText: "Accepted, 3 of 3 seeds",
    source: "docs/insat-multiseed-result.md",
    seeds: [
      { seed: 7, margin: 0.107, lo: 0.078, hi: 0.135 },
      { seed: 1337, margin: 0.123, lo: 0.096, hi: 0.154 },
      { seed: 2024, margin: 0.112, lo: 0.083, hi: 0.142 },
    ],
  },
  {
    id: "h1test",
    label: "GOES-19 · 10-minute test split",
    sensor: "GOES-19",
    setting: "First scoring on data nothing had chosen, held-out ISO weeks",
    blocks: "8 weeks per seed",
    rule: "MAE and RMSE intervals clear of zero in at least 2 of 3 seeds",
    verdict: "rejected",
    verdictText: "Rejected, 1 of 3 seeds",
    source: "docs/test-result.md",
    seeds: [
      { seed: 1337, margin: 0.081, lo: 0.066, hi: 0.095 },
      { seed: 2024, margin: -0.06, lo: -0.252, hi: 0.089 },
      { seed: 7, margin: 0.007, lo: -0.144, hi: 0.071 },
    ],
  },
];

/** Whether an interval lies entirely above zero (the project's "clear of zero" for a model-better margin). */
export const clearsZero = (s: SeedMargin) => s.lo > 0;

export const seedsClearing = (e: Experiment) => e.seeds.filter(clearsZero).length;

export type Outcome = { claim: string; sensor: string; result: string; tone: "accepted" | "rejected" | "note"; source: string };

/** Other recorded outcomes worth showing next to the forest plot. Figures as stated in the result files. */
export const OUTCOMES: Outcome[] = [
  { claim: "Classical optical flow beats a learned flow network (RAFT-lite)", sensor: "GOES-19", result: "Accepted · mean +1.05 dB PSNR", tone: "accepted", source: "docs/h1prime-result.md" },
  { claim: "Fine-tuning on INSAT beats zero-shot transfer", sensor: "INSAT-3DR/3DS", result: "Accepted · mean +0.397 dB PSNR, 3 of 3 seeds", tone: "accepted", source: "docs/insat-multiseed-result.md" },
  { claim: "Per-pixel uncertainty is calibrated", sensor: "GOES-19", result: "An early result, not pre-registered: calibration error 0.125 K and z-spread 1.036 on 60 held-out triplets, one seed, the old two-way split. The project's own pre-registration says it cannot carry a paper. A replication under the clean protocol is pre-registered; no outcome for it is on record", tone: "note", source: "docs/calibration-result.md, docs/calibration-rerun-preregistration.md" },
  { claim: "An early headline margin", sensor: "GOES-19", result: "Retracted in place. In the run behind it, 53 of 60 scored triplets had been seen in training. Fixed by adding a split and recording which frames were scored", tone: "rejected", source: "docs/evaluation-audit.md" },
];

export const METHOD_POINTS: Array<{ title: string; body: string }> = [
  { title: "Pre-registered", body: "Thresholds and the decision rule are committed to git before the data is scored." },
  { title: "Held out", body: "Scored on days or weeks that no training, validation or hyperparameter choice touched." },
  { title: "Block bootstrap", body: "Intervals resample whole days or weeks, because scenes minutes apart are nearly the same observation." },
  { title: "Several seeds", body: "Three independently trained models per claim; the rule names how many must agree." },
  { title: "Negative results kept", body: "Rejected claims and a retracted number stay in the record, with the reason." },
];

export const CAVEATS = [
  "Three seeds and 8 to 10 day- or week-blocks are thin for a calibrated interval; the project's own files call these intervals indicative.",
  "Margins are small, around 0.1 K of mean absolute error, and they describe these held-out sets only.",
  "These figures come from the project's written results, produced outside this app. The demo data in the Console and Research views is separate and says nothing about SatTSR.",
];
