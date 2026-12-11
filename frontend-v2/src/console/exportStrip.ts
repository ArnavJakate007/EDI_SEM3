/**
 * Lay the provenance strip of an exported PNG out over as many lines as the image width needs, so no label is ever
 * cut off. Whole parts stay together where they fit ("DEMO DATA" always does); only a part wider than the image
 * on its own is broken, at spaces first.
 */
export function wrapStrip(parts: readonly string[], maxWidth: number, measure: (s: string) => number, separator = "  ·  "): string[] {
  const lines: string[] = [];
  let line = "";
  const add = (piece: string, joiner: string) => {
    const joined = line ? `${line}${joiner}${piece}` : piece;
    if (measure(joined) <= maxWidth) { line = joined; return; }
    if (line) lines.push(line);
    line = "";
    if (measure(piece) <= maxWidth) { line = piece; return; }
    const words = piece.split(" ").filter(Boolean);
    if (words.length > 1) { words.forEach((w) => add(w, " ")); return; }
    // A single unbroken word (a long run id): cut it by characters.
    for (const ch of piece) {
      if (line && measure(line + ch) > maxWidth) { lines.push(line); line = ""; }
      line += ch;
    }
  };
  parts.forEach((p) => add(p, separator));
  if (line) lines.push(line);
  return lines;
}

/** What an exported picture shows. Everything the strip says comes from here, never from the pixels. */
export type StripInfo = {
  /** The view actually on the stage, which is the plain frame when the chosen mode does not apply. */
  view: "frame" | "compare" | "error" | "sigma";
  synthetic: boolean; demo: boolean;
  run: string; index: number; frames: number; time: string;
  modelName: string; modelVersion: string; baselineName: string;
  compare?: { a: string; b: string; placement: "swipe" | "side" | "stacked"; missing: string[] };
  error?: { pred: "model" | "baseline"; signed: boolean };
};

const PLACES = { swipe: ["left of the divider", "right of the divider"], side: ["left", "right"], stacked: ["top", "bottom"] } as const;

/** The strip's statements, headline first. Only a plain observed frame is ever headed "OBSERVED". */
export function stripParts(i: StripInfo): string[] {
  const model = `${i.modelName}${i.modelVersion ? ` (version ${i.modelVersion})` : ""}`;
  let head: string, mode: string, detail: string[];
  if (i.view === "compare" && i.compare) {
    const names: Record<string, string> = {
      truth: "● held-out truth (real observation, withheld from the model)",
      model: `◇ SYNTHETIC model output: ${model}`,
      baseline: `◇ SYNTHETIC baseline estimate: ${i.baselineName}`,
    };
    const { a, b, placement, missing } = i.compare;
    head = "COMPARISON · contains synthetic imagery";
    mode = `view: Compare, ${placement === "swipe" ? "swipe" : "side by side"}`;
    detail = [a, b].map((id, k) => `${PLACES[placement][k]}: ${names[id] ?? id}${missing.includes(id) ? " (NOT LOADED, blank)" : ""}`);
  } else if (i.view === "error" && i.error) {
    const who = i.error.pred === "model" ? model : i.baselineName;
    head = "✕ ERROR MAP · computed difference, not an observation";
    mode = `view: ${i.error.signed ? "signed" : "absolute"} error`;
    detail = [i.error.signed ? `${who} minus held-out truth` : `distance of ${who} from held-out truth`];
  } else if (i.view === "sigma") {
    head = "± PREDICTED UNCERTAINTY · not an observation";
    mode = "view: Uncertainty (σ)";
    detail = [i.demo ? "demo stand-in σ, not any model's uncertainty" : `σ claimed by ${model}, not a measured error`];
  } else {
    head = i.synthetic ? "◇ SYNTHETIC · model output, not an observation" : "● OBSERVED";
    mode = "view: Frame";
    detail = [i.synthetic ? `model: ${model}` : "satellite measurement"];
  }
  return [head, ...(i.demo ? ["DEMO DATA"] : []), i.run, `frame ${i.index + 1} of ${i.frames}`, i.time, mode, ...detail];
}

/** A file name that cannot be mistaken for an observation when it is not one. */
export function exportName(i: StripInfo): string {
  const kind = i.view === "frame" ? (i.synthetic ? "synthetic" : "observed") : { compare: "comparison", error: "error-map", sigma: "uncertainty" }[i.view];
  return `sattsr_${i.run}_${String(i.index).padStart(3, "0")}_${kind}${i.demo ? "_DEMO" : ""}.png`;
}
