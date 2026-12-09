import { useEffect, useRef } from "react";
import { axisBottom, axisLeft } from "d3-axis";
import { scaleLinear } from "d3-scale";
import { select } from "d3-selection";
import { BrutalBadge, BrutalButton, BrutalPanel } from "./brutal";
import { downloadSVG } from "../lib/exportChart";

/** One confidence bin: predicted spread against the error actually observed. */
export type ReliabilityBin = {
  /** Mean predicted sigma in the bin (K). */
  predicted: number;
  /** Mean absolute error actually observed in the bin (K). */
  observed: number;
  n: number;
};

type Props = {
  bins: ReliabilityBin[] | null;
  /** Why there are no bins yet, shown instead of an empty chart. */
  unavailable?: string;
  onHoverBin?: (bin: ReliabilityBin | null) => void;
};

const SIZE = 400;
const M = { top: 16, right: 16, bottom: 44, left: 52 };

/**
 * Calibration of predicted uncertainty: predicted sigma against observed error,
 * with the diagonal marking perfect calibration. Points above the line are
 * overconfident (errors larger than the model claimed), below are underconfident.
 *
 * Built here so Phase 4 only has to supply bins once the variance head exists.
 */
export function ReliabilityDiagram({ bins, unavailable, onHoverBin }: Props) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = select(ref.current);
    svg.selectAll("*").remove();
    if (!bins?.length) return;

    const max = Math.max(...bins.flatMap((b) => [b.predicted, b.observed])) * 1.1 || 1;
    const x = scaleLinear().domain([0, max]).range([M.left, SIZE - M.right]);
    const y = scaleLinear().domain([0, max]).range([SIZE - M.bottom, M.top]);

    svg.append("g").attr("transform", `translate(0,${SIZE - M.bottom})`)
      .call(axisBottom(x).ticks(5)).attr("color", "currentColor");
    svg.append("g").attr("transform", `translate(${M.left},0)`)
      .call(axisLeft(y).ticks(5)).attr("color", "currentColor");

    svg.append("line")
      .attr("x1", x(0)).attr("y1", y(0)).attr("x2", x(max)).attr("y2", y(max))
      .attr("stroke", "currentColor").attr("stroke-width", 2).attr("stroke-dasharray", "7 5");

    const r = scaleLinear()
      .domain([0, Math.max(...bins.map((b) => b.n))])
      .range([4, 13]);

    svg.selectAll("circle").data(bins).join("circle")
      .attr("cx", (b) => x(b.predicted))
      .attr("cy", (b) => y(b.observed))
      .attr("r", (b) => r(b.n))
      .attr("fill", "var(--accent-steel)")
      .attr("stroke", "currentColor")
      .attr("stroke-width", 2)
      .on("pointerenter", (_e, b) => onHoverBin?.(b))
      .on("pointerleave", () => onHoverBin?.(null));

    svg.append("text").attr("x", SIZE / 2).attr("y", SIZE - 6)
      .attr("text-anchor", "middle").attr("font-size", 12).attr("fill", "currentColor")
      .text("predicted σ (K)");
    svg.append("text").attr("transform", `rotate(-90)`).attr("x", -SIZE / 2).attr("y", 14)
      .attr("text-anchor", "middle").attr("font-size", 12).attr("fill", "currentColor")
      .text("observed |error| (K)");
  }, [bins, onHoverBin]);

  return (
    <BrutalPanel
      as="figure"
      className="chart-panel"
      title="Calibration"
      actions={
        bins?.length
          ? <BrutalButton size="sm" onClick={() => ref.current && downloadSVG(ref.current, "reliability.svg")}>SVG</BrutalButton>
          : <BrutalBadge tone="warning">Phase 4</BrutalBadge>
      }
    >
      {bins?.length ? (
        <>
          <svg ref={ref} viewBox={`0 0 ${SIZE} ${SIZE}`} className="reliability" role="img"
            aria-label={
              "Reliability diagram: " +
              bins.map((b) => `predicted ${b.predicted.toFixed(2)} K, observed ${b.observed.toFixed(2)} K, n=${b.n}`).join("; ")
            } />
          <figcaption className="muted small">
            Dashed line = perfect calibration. Above it the model is overconfident, below it underconfident.
            Point size is the number of pixels in the bin.
          </figcaption>
        </>
      ) : (
        <p className="muted">
          {unavailable ?? "No predicted uncertainty yet: the model has no variance head, so there is nothing to calibrate."}
        </p>
      )}
    </BrutalPanel>
  );
}
