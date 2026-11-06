import { motion } from "framer-motion";
import { useState } from "react";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import {
  ARCHITECTURE_INTRO, ARCHITECTURE_NODES, ARCHITECTURE_STATS, ARCHITECTURE_VARIANCE_NODE,
} from "./content";

const ALL_NODES = [...ARCHITECTURE_NODES, ARCHITECTURE_VARIANCE_NODE];

export function Architecture() {
  const reducedMotion = usePrefersReducedMotion();
  const [selectedId, setSelectedId] = useState(ARCHITECTURE_NODES[0].id);
  const selected = ALL_NODES.find((node) => node.id === selectedId) ?? ARCHITECTURE_NODES[0];

  return (
    <motion.section
      className="architecture"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
    >
      <p className="label">{ARCHITECTURE_INTRO.eyebrow}</p>
      <h2>{ARCHITECTURE_INTRO.headline}</h2>
      <p className="architecture__body muted">{ARCHITECTURE_INTRO.body}</p>

      <div className="architecture__flow">
        {ARCHITECTURE_NODES.map((node) => (
          <button
            key={node.id}
            type="button"
            className="architecture__node"
            data-active={selectedId === node.id}
            onClick={() => setSelectedId(node.id)}
            aria-pressed={selectedId === node.id}
          >
            {node.title}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="architecture__node architecture__node--optional"
        data-active={selectedId === ARCHITECTURE_VARIANCE_NODE.id}
        onClick={() => setSelectedId(ARCHITECTURE_VARIANCE_NODE.id)}
        aria-pressed={selectedId === ARCHITECTURE_VARIANCE_NODE.id}
      >
        {ARCHITECTURE_VARIANCE_NODE.title}
      </button>

      <p className="architecture__detail">{selected.detail}</p>

      <dl className="architecture__stats">
        {ARCHITECTURE_STATS.map((stat) => (
          <div key={stat.label}>
            <dt className="architecture__stat-label">{stat.label}</dt>
            <dd className="architecture__stat-value">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </motion.section>
  );
}
