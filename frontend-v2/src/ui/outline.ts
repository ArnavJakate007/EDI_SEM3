import type { Role } from "./icons";

/** The frame outline drawn on the canvas for each provenance: colour and line pattern, so neither is needed alone.
 *  A canvas cannot read CSS variables; a unit test keeps these equal to the stylesheet's. */
export const OUTLINE: Record<Role, { colour: string; dash: number[] }> = {
  observed: { colour: "#62c9e8", dash: [] },
  synthetic: { colour: "#f3b748", dash: [7, 5] },
  model: { colour: "#f3b748", dash: [7, 5] },
  truth: { colour: "#9be28a", dash: [] },             // drawn double
  baseline: { colour: "#b69bff", dash: [2, 4] },
  error: { colour: "#ee5a96", dash: [] },
  sigma: { colour: "#e6ecf7", dash: [10, 3, 2, 3] },
};

/** The box dragged with the region tool is a selection, so it is ion blue. */
export const SELECTION = "#98b6ff";
