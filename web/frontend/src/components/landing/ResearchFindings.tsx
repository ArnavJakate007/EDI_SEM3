import { motion } from "framer-motion";
import { useState } from "react";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { RESEARCH_FINDINGS, RESEARCH_INTRO } from "./content";

export function ResearchFindings() {
  const reducedMotion = usePrefersReducedMotion();
  const [selectedId, setSelectedId] = useState(RESEARCH_FINDINGS[0].id);
  const selected = RESEARCH_FINDINGS.find((f) => f.id === selectedId) ?? RESEARCH_FINDINGS[0];
  const selectedIndex = RESEARCH_FINDINGS.findIndex((f) => f.id === selectedId);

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

      <div className="research-findings__explorer">
        <div className="research-findings__index">
          {RESEARCH_FINDINGS.map((finding, i) => (
            <button
              key={finding.id}
              type="button"
              className="research-findings__item"
              data-active={selectedId === finding.id}
              onClick={() => setSelectedId(finding.id)}
              aria-pressed={selectedId === finding.id}
            >
              <span className="research-findings__item-number mono">{String(i + 1).padStart(2, "0")}</span>
              <span className="research-findings__item-question">{finding.question}</span>
              <span className="research-findings__item-status" data-status={finding.status}>{finding.status}</span>
            </button>
          ))}
        </div>

        <dl className="research-findings__detail" key={selected.id} data-index={selectedIndex}>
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
      </div>
    </motion.section>
  );
}
