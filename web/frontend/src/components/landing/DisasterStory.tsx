import assamRescue from "../../assets/landing/disasters/assam/flood-rescue-operation.jpg";
import assamSubmerged from "../../assets/landing/disasters/assam/submerged-settlement.jpg";
import assamWide from "../../assets/landing/disasters/assam/wider-regional-inundation.jpg";
import nepalAerial from "../../assets/landing/disasters/nepal/aerial-affected-settlement.jpg";
import nepalBridge from "../../assets/landing/disasters/nepal/bridge-damaged-infrastructure.jpg";
import nepalDebris from "../../assets/landing/disasters/nepal/settlement-debris-flow.jpg";
import { FEATURED_RESEARCH_INTRO, GROUND_PHOTO_DISCLAIMER, REGION_EXAMPLES, REVISIT_STRIP } from "./content";
import { RegionComposition, type RegionImage } from "./RegionComposition";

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

// What half an hour does on the ground: two places, photographed, toned as moonlight
// with the rest of the page's pictures. The storm seen from orbit is OrbitToFani.
export function DisasterStory() {
  return (
    <section className="disaster-story">
      <div className="container">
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

        <div className="disaster-story__regions">
          <RegionComposition region={REGION_EXAMPLES[0]} images={NEPAL_IMAGES} />
          <RegionComposition region={REGION_EXAMPLES[1]} images={ASSAM_IMAGES} />
        </div>

        <p className="disaster-story__disclaimer">{GROUND_PHOTO_DISCLAIMER}</p>
      </div>
    </section>
  );
}
