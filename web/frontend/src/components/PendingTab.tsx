import { BrutalBadge, BrutalPanel } from "./brutal";
import type { TabId } from "./TabBar";

type Pending = {
  title: string;
  phase: number;
  blocked: boolean;
  needs: string[];
};

// What each not-yet-built view is waiting on, stated plainly so nobody mistakes
// an empty tab for a result. Blocked = needs data or a model the pipeline does
// not produce yet, not just frontend work.
const PENDING: Record<Exclude<TabId, "metrics">, Pending> = {
  error: {
    title: "Error inspection",
    phase: 2,
    blocked: true,
    needs: [
      "Ground-truth and Farnebäck frames written per synthetic timestamp (evaluation computes them but does not keep them)",
      "An endpoint serving raw brightness temperature, not colour-mapped PNGs, for the pixel inspector",
    ],
  },
  confidence: {
    title: "Uncertainty",
    phase: 4,
    blocked: true,
    needs: ["A variance (σ²) head on the model. It does not exist yet, so there is nothing to display."],
  },
  motion: {
    title: "Motion & AMV validation",
    phase: 5,
    blocked: true,
    needs: [
      "Optical-flow fields exported from inference (RAFT-lite runs, but its output is discarded)",
      "ISRO rapid-scan AMV reference data (INSAT-3DR ingestion is still at 0 frames)",
    ],
  },
  monitor: {
    title: "Operational monitoring",
    phase: 6,
    blocked: true,
    needs: ["Backend endpoints for ingestion status and model health. None exist; the frontend will not invent them."],
  },
};

export function PendingTab({ tab }: { tab: Exclude<TabId, "metrics"> }) {
  const p = PENDING[tab];
  return (
    <BrutalPanel
      title={p.title}
      actions={
        <div className="pill-group">
          <BrutalBadge>Phase {p.phase}</BrutalBadge>
          <BrutalBadge tone={p.blocked ? "warning" : "default"}>
            {p.blocked ? "Needs backend data" : "Not built yet"}
          </BrutalBadge>
        </div>
      }
    >
      <p>Not built in this phase. Prerequisites:</p>
      <ul className="pending-list">
        {p.needs.map((need) => <li key={need}>{need}</li>)}
      </ul>
    </BrutalPanel>
  );
}
