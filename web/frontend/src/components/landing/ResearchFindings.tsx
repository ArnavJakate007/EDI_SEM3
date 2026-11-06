import { motion } from "framer-motion";
import { useState } from "react";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { DOES_NOT_CLAIM, RESEARCH_FINDINGS, RESEARCH_INTRO } from "./content";

export function ResearchFindings() {
  const reducedMotion = usePrefersReducedMotion();
  const [selectedId, setSelectedId] = useState(RESEARCH_FINDINGS[0].id);
  const selected = RESEARCH_FINDINGS.find((f) => f.id === selectedId) ?? RESEARCH_FINDINGS[0];

  return (
    <motion.section
      className="research-findings"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
    >
      <p className="label">{RESEARCH_INTRO.eyebrow}</p>
      <h2>{RESEARCH_INTRO.headline}</h2>
      <p className="research-findings__body muted">{RESEARCH_INTRO.body}</p>

      <div className="research-findings__list">
        {RESEARCH_FINDINGS.map((finding) => (
          <button
            key={finding.id}
            type="button"
            className="research-findings__item"
            data-active={selectedId === finding.id}
            onClick={() => setSelectedId(finding.id)}
            aria-pressed={selectedId === finding.id}
          >
            {finding.question}
          </button>
        ))}
      </div>

      <dl className="research-findings__detail">
        <dt>Hypothesis</dt>
        <dd>{selected.hypothesis}</dd>
        <dt>Setup</dt>
        <dd>{selected.setup}</dd>
        <dt>Result</dt>
        <dd>{selected.result}</dd>
        <dt>Interpretation</dt>
        <dd>{selected.interpretation}</dd>
        <dt>Documentation</dt>
        <dd className="mono small">{selected.doc}</dd>
      </dl>

      <div className="research-findings__does-not-claim">
        <h3>What sattsr does not claim</h3>
        <ul>
          {DOES_NOT_CLAIM.map((claim) => (
            <li key={claim}>{claim}</li>
          ))}
        </ul>
      </div>
    </motion.section>
  );
}
