import { useState } from "react";
import { RESEARCH_FINDINGS, RESEARCH_INTRO } from "./content";

export function ResearchFindings() {
  const [selectedId, setSelectedId] = useState(RESEARCH_FINDINGS[0].id);
  const selected = RESEARCH_FINDINGS.find((f) => f.id === selectedId) ?? RESEARCH_FINDINGS[0];
  const selectedIndex = RESEARCH_FINDINGS.findIndex((f) => f.id === selectedId);

  return (
    <section className="research-findings">
      <div className="container">
        <h2 className="research-findings__headline">{RESEARCH_INTRO.headline}</h2>

        {/* An index read across, not down: the five questions stand side by side as
            the columns of one register, and the chosen one opens beneath them. */}
        <div className="research-findings__explorer">
          <p className="research-findings__hint">{RESEARCH_INTRO.body}</p>
          <ol className="research-findings__index">
            {RESEARCH_FINDINGS.map((finding) => (
              <li key={finding.id}>
                <button
                  type="button"
                  className="research-findings__item"
                  data-active={selectedId === finding.id}
                  onClick={() => setSelectedId(finding.id)}
                  aria-pressed={selectedId === finding.id}
                >
                  <span className="research-findings__item-question">{finding.question}</span>
                  <span className="research-findings__item-status" data-status={finding.status}>{finding.status}</span>
                </button>
              </li>
            ))}
          </ol>

          <dl className="research-findings__detail" key={selected.id} data-index={selectedIndex}>
            <dt>Setup</dt>
            <dd>{selected.setup}</dd>
            <dt>Result</dt>
            <dd>{selected.result}</dd>
            <dt>Interpretation</dt>
            <dd>{selected.interpretation}</dd>
            <dt>Documentation</dt>
            <dd><code>{selected.doc}</code></dd>
          </dl>
        </div>
      </div>
    </section>
  );
}
