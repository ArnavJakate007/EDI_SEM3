// Which analysis modes can run on the frame on screen, and, when one cannot, why. The reason is
// shown to the user: a control that is simply absent teaches nothing, a control that says
// "needs a holdout run" does.

export type Mode = "observe" | "compare" | "error" | "sigma" | "winds" | "export";
export const MODES: ReadonlyArray<{ id: Mode; label: string; short: string }> = [
  { id: "observe", label: "Observe", short: "Obs" },
  { id: "compare", label: "Compare", short: "Cmp" },
  { id: "error", label: "Error", short: "Err" },
  { id: "sigma", label: "Uncertainty", short: "Uncert." },
  { id: "winds", label: "Motion", short: "Mot" },
  { id: "export", label: "Export", short: "Out" },
];

/** `short` fits the caption bar without being cut off; `reason` is the whole explanation. */
export type Block = { ok: true } | { ok: false; reason: string; short: string };

export type Context = {
  holdout: boolean;
  hasVariance: boolean;
  frameSynthetic: boolean;
  /** Frame indices that have a held-out observation; null while unknown. */
  truthIndexes: ReadonlySet<number> | null;
  frameIndex: number;
};

export function modeBlock(mode: Mode, c: Context): Block {
  const no = (short: string, reason: string): Block => ({ ok: false, short, reason });
  switch (mode) {
    case "observe":
    case "export":
      return { ok: true };
    case "compare":
    case "error": {
      if (!c.holdout) return no("not a holdout run", "This is not a holdout run, so no withheld observation exists to compare against. Re-run inference with --holdout.");
      if (!c.frameSynthetic) return no("pick a synthetic frame", "This frame is an observation, not a model output. Pick a synthetic frame to compare it with its held-out truth.");
      if (c.truthIndexes && !c.truthIndexes.has(c.frameIndex)) return no("no held-out truth", "No held-out observation matches this synthetic frame.");
      return { ok: true };
    }
    case "sigma":
      if (!c.hasVariance) return no("run has no variance", "This run was made without the variance head, so there is no predicted σ to show.");
      if (!c.frameSynthetic) return no("pick a synthetic frame", "Observed frames carry no model uncertainty; σ exists only for synthetic frames.");
      return { ok: true };
    case "winds":
      return no("not built yet", "Not built yet. Derived winds are scored against NOAA ABI-L2-DMWF files, which the server must be pointed at; this build does not display them.");
  }
}
