import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import type { RegionExample } from "./content";

export interface RegionImage {
  src: string;
  alt: string;
}

/** A dominant photograph (~65-70% of the composition) with two supporting
 * thumbnails. Clicking a thumbnail crossfades it into the dominant slot --
 * this is a self-contained UI interaction, so Framer Motion owns it (GSAP,
 * in DisasterStory, owns only the scroll-driven reveal of the section as a
 * whole, never the same property). */
export function RegionComposition({
  region, images, reverse,
}: {
  region: RegionExample;
  images: RegionImage[];
  reverse?: boolean;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [selected, setSelected] = useState(0);
  const supportingIndexes = images.map((_, i) => i).filter((i) => i !== selected);

  return (
    <div
      className={`region-composition${reverse ? " region-composition--reverse" : ""}`}
      data-region={region.place.toLowerCase()}
    >
      <div className="region-composition__meta">
        <span className="region-composition__number mono">{region.number}</span>
        <h3>{region.place}</h3>
        <p className="region-composition__label">{region.label}</p>
        <p className="region-composition__description muted">{region.description}</p>
      </div>

      <div className="region-composition__images">
        <div className="region-composition__dominant">
          <AnimatePresence>
            <motion.img
              key={images[selected].src}
              src={images[selected].src}
              alt={images[selected].alt}
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0 }}
              transition={{ duration: 0.4 }}
            />
          </AnimatePresence>
        </div>
        <div className="region-composition__supporting">
          {supportingIndexes.map((i) => (
            <button
              key={images[i].src}
              type="button"
              className="region-composition__thumb"
              onClick={() => setSelected(i)}
              aria-label={`Show photo: ${images[i].alt}`}
            >
              <img src={images[i].src} alt={images[i].alt} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
