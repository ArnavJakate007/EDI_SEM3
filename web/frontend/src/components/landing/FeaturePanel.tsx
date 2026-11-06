import type { FeatureCopy } from "./content";

export function FeaturePanel({ feature, align }: { feature: FeatureCopy; align: "left" | "right" }) {
  return (
    <div className={`feature-panel feature-panel--${align}`}>
      <span className="feature-panel__number">{feature.number}</span>
      <h3>{feature.heading}</h3>
      <p>{feature.body}</p>
    </div>
  );
}
