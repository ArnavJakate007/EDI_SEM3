import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";
import assamRescue from "../../assets/landing/disasters/assam/flood-rescue-operation.jpg";
import assamSubmerged from "../../assets/landing/disasters/assam/submerged-settlement.jpg";
import assamWide from "../../assets/landing/disasters/assam/wider-regional-inundation.jpg";
import nepalAerial from "../../assets/landing/disasters/nepal/aerial-affected-settlement.jpg";
import nepalBridge from "../../assets/landing/disasters/nepal/bridge-damaged-infrastructure.jpg";
import nepalDebris from "../../assets/landing/disasters/nepal/settlement-debris-flow.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { FEATURED_RESEARCH_INTRO, GROUND_PHOTO_DISCLAIMER, REGION_EXAMPLES, REVISIT_STRIP } from "./content";
import { RegionComposition, type RegionImage } from "./RegionComposition";

gsap.registerPlugin(ScrollTrigger);

const NEPAL_IMAGES: RegionImage[] = [
  { src: nepalDebris, alt: "Aerial view of a Nepali river-valley settlement, multi-storey buildings partially buried under flood debris and mud." },
  { src: nepalAerial, alt: "Aerial view of a flood-affected Nepali town beside a wide, debris-filled river channel." },
  { src: nepalBridge, alt: "A steel truss bridge collapsed into a fast-moving, debris-laden river, with damaged riverside buildings alongside." },
];

const ASSAM_IMAGES: RegionImage[] = [
  { src: assamSubmerged, alt: "A family crosses floodwater by small boat past partially submerged thatched structures in Assam." },
  { src: assamRescue, alt: "Uniformed rescue personnel in an inflatable boat approach flood-affected residents standing in waist-deep water." },
  { src: assamWide, alt: "Aerial view of a riverside Assam town with extensive floodwater surrounding homes and trees across a wide area." },
];

export function DisasterStory() {
  const reducedMotion = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);

  // GSAP/ScrollTrigger owns this section-level reveal choreography; Framer
  // Motion (inside RegionComposition) separately owns the image-crossfade
  // interaction -- the two never animate the same element.
  useEffect(() => {
    if (reducedMotion || !sectionRef.current) return;
    const root = sectionRef.current;

    const tl = gsap.timeline({
      scrollTrigger: { trigger: root, start: "top 75%", end: "bottom 60%", scrub: 0.6 },
    });
    tl.from(root.querySelector(".disaster-story__eyebrow"), { opacity: 0, y: 12 })
      .from(root.querySelector(".disaster-story__headline"), { opacity: 0, y: 20 }, "<0.1")
      .from(root.querySelector(".disaster-story__revisit"), { opacity: 0, y: 12 }, "<0.2")
      .from(root.querySelector('[data-region="nepal"]'), { opacity: 0, y: 32 }, "<0.2")
      .from(root.querySelectorAll('[data-region="nepal"] .region-composition__thumb'), { opacity: 0, y: 16, stagger: 0.08 }, "<0.15")
      .from(root.querySelector('[data-region="assam"]'), { opacity: 0, y: 32 }, "<0.3")
      .from(root.querySelectorAll('[data-region="assam"] .region-composition__thumb'), { opacity: 0, y: 16, stagger: 0.08 }, "<0.15");

    return () => {
      tl.scrollTrigger?.kill();
      tl.kill();
    };
  }, [reducedMotion]);

  return (
    <section className="disaster-story" ref={sectionRef}>
      <p className="disaster-story__eyebrow label">{FEATURED_RESEARCH_INTRO.eyebrow}</p>
      <h2 className="disaster-story__headline">{FEATURED_RESEARCH_INTRO.headline}</h2>

      <div className="disaster-story__revisit" aria-hidden="true">
        <span>{REVISIT_STRIP.a}</span>
        <span className="disaster-story__revisit-gap">
          <i />
          {REVISIT_STRIP.gapLabel}
          <i />
        </span>
        <span>{REVISIT_STRIP.b}</span>
      </div>

      <RegionComposition region={REGION_EXAMPLES[0]} images={NEPAL_IMAGES} />
      <RegionComposition region={REGION_EXAMPLES[1]} images={ASSAM_IMAGES} reverse />

      <p className="disaster-story__disclaimer small muted">{GROUND_PHOTO_DISCLAIMER}</p>
    </section>
  );
}
