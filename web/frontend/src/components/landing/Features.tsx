import frameA from "../../assets/landing/frame-a.jpg";
import frameB from "../../assets/landing/frame-b.jpg";
import { FEATURES } from "./content";
import { FeaturePanel } from "./FeaturePanel";

// Real sample frames reused across cards; the middle card (provenance/honesty) has
// no specific photo to show, so it falls back to the ambient background instead.
const VISUALS: Array<string | undefined> = [frameA, undefined, frameB];

export function Features() {
  return (
    <section aria-label="Features" className="features">
      {FEATURES.map((feature, index) => (
        <FeaturePanel
          key={feature.number}
          feature={feature}
          image={VISUALS[index % VISUALS.length]}
          imageSide={index % 2 === 0 ? "right" : "left"}
        />
      ))}
    </section>
  );
}
