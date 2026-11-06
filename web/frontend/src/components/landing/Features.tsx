import { FEATURES } from "./content";
import { FeaturePanel } from "./FeaturePanel";

export function Features() {
  return (
    <section aria-label="Features" className="features">
      {FEATURES.map((feature, index) => (
        <FeaturePanel key={feature.number} feature={feature} align={index % 2 === 0 ? "left" : "right"} />
      ))}
    </section>
  );
}
