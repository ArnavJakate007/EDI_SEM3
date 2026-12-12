import { useState } from "react";
import {
  ARCHITECTURE_INTRO, ARCHITECTURE_NODES, ARCHITECTURE_STATS, ARCHITECTURE_VARIANCE_NODE,
} from "./content";

const ALL_NODES = [...ARCHITECTURE_NODES, ARCHITECTURE_VARIANCE_NODE];

// Layout in a 1000x230 viewBox, shared by the SVG connectors and the HTML node
// buttons (positioned by percentage of the same box) -- the diagram is a real,
// coordinate-driven system, not a flex row with CSS dividers standing in for one.
const VIEW_W = 1000;
const VIEW_H = 230;
const ROW_Y = 40;
const NODE_H = 70;
const NODE_W = 160;
const MAIN_X = [100, 300, 500, 700, 900];
const BRANCH = { x: 600, y: 150, w: 260, h: 50 };

function pct(value: number, total: number) {
  return `${(value / total) * 100}%`;
}

export function Architecture() {
  const [selectedId, setSelectedId] = useState(ARCHITECTURE_NODES[0].id);
  const selected = ALL_NODES.find((node) => node.id === selectedId) ?? ARCHITECTURE_NODES[0];

  const connectors: [number, number][] = [];
  for (let i = 0; i < MAIN_X.length - 1; i++) {
    connectors.push([MAIN_X[i] + NODE_W / 2, MAIN_X[i + 1] - NODE_W / 2]);
  }

  return (
    <section id="methodology" className="architecture">
      <div className="container">
        <h2 className="architecture__headline">{ARCHITECTURE_INTRO.headline}</h2>
      </div>

      {/* The pipeline on a drafting band: the diagram is a measured system, so it
          sits on a measured ground, edge to edge, apart from the page's prose. */}
      <div className="architecture__band">
        <div className="container">
          <p className="architecture__hint">{ARCHITECTURE_INTRO.body}</p>
          <div className="architecture__diagram-scroll">
            <div className="architecture__diagram">
              <svg
                className="architecture__svg"
                viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                {connectors.map(([x1, x2]) => (
                  <line
                    key={`${x1}-${x2}`}
                    x1={x1} y1={ROW_Y + NODE_H / 2} x2={x2} y2={ROW_Y + NODE_H / 2}
                    className="architecture__connector"
                  />
                ))}
                <line
                  x1={BRANCH.x} y1={ROW_Y + NODE_H} x2={BRANCH.x} y2={BRANCH.y}
                  className="architecture__connector architecture__connector--branch"
                />
              </svg>

              {ARCHITECTURE_NODES.map((node, i) => (
                <button
                  key={node.id}
                  type="button"
                  className="architecture__node"
                  data-active={selectedId === node.id}
                  onClick={() => setSelectedId(node.id)}
                  aria-pressed={selectedId === node.id}
                  style={{
                    left: pct(MAIN_X[i] - NODE_W / 2, VIEW_W),
                    top: pct(ROW_Y, VIEW_H),
                    width: pct(NODE_W, VIEW_W),
                    height: pct(NODE_H, VIEW_H),
                  }}
                >
                  {node.title}
                </button>
              ))}

              <button
                type="button"
                className="architecture__node architecture__node--optional"
                data-active={selectedId === ARCHITECTURE_VARIANCE_NODE.id}
                onClick={() => setSelectedId(ARCHITECTURE_VARIANCE_NODE.id)}
                aria-pressed={selectedId === ARCHITECTURE_VARIANCE_NODE.id}
                style={{
                  left: pct(BRANCH.x - BRANCH.w / 2, VIEW_W),
                  top: pct(BRANCH.y, VIEW_H),
                  width: pct(BRANCH.w, VIEW_W),
                  height: pct(BRANCH.h, VIEW_H),
                }}
              >
                {ARCHITECTURE_VARIANCE_NODE.title}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="container architecture__readout">
        <div className="architecture__stage" aria-live="polite">
          <p className="architecture__stage-name">{selected.title}</p>
          <p className="architecture__detail">{selected.detail}</p>
        </div>

        <dl className="architecture__figures">
          {ARCHITECTURE_STATS.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd className="figure">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
