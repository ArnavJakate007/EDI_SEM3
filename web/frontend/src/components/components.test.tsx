import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BrutalBadge, BrutalButton, BrutalCard, BrutalPanel } from "./brutal";
import { CloudBadge, cloudBasisText } from "./CloudBadge";
import type { FrameMetadata, ManifestFrame } from "../lib/api";

afterEach(cleanup);

describe("Brutal components", () => {
  it("button carries the shared classes and the press interaction", () => {
    render(<BrutalButton>Go</BrutalButton>);
    const b = screen.getByRole("button", { name: "Go" });
    expect(b.className).toContain("brutal-button");
    expect(b.className).toContain("brutal-press");
    expect(b.getAttribute("type")).toBe("button");
  });

  it("pressed buttons invert and expose aria-pressed", () => {
    render(<BrutalButton pressed>On</BrutalButton>);
    const b = screen.getByRole("button", { name: "On" });
    expect(b.getAttribute("aria-pressed")).toBe("true");
    expect(b.className).toContain("brutal--inverted");
  });

  it("renders a link when given href", () => {
    render(<BrutalButton href="/x.nc">Download</BrutalButton>);
    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe("/x.nc");
  });

  it("badges are static unless clickable", () => {
    const onClick = vi.fn();
    const { rerender } = render(<BrutalBadge>Idle</BrutalBadge>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("Idle").className).not.toContain("brutal-press");
    rerender(<BrutalBadge onClick={onClick}>Live</BrutalBadge>);
    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("panel is heavy, card is standard", () => {
    const { container } = render(
      <>
        <BrutalPanel title="P">x</BrutalPanel>
        <BrutalCard title="C">y</BrutalCard>
      </>,
    );
    expect(container.querySelector(".brutal-panel")).not.toBeNull();
    expect(container.querySelector(".brutal-card")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "P" })).toBeTruthy();
  });
});

const FRAMES: ManifestFrame[] = [
  { index: 0, timestamp: "2025-01-05T00:00:20+00:00", synthetic: false },
  { index: 1, timestamp: "2025-01-05T00:05:20+00:00", synthetic: true },
  { index: 2, timestamp: "2025-01-05T00:10:20+00:00", synthetic: false },
];

function meta(overrides: Partial<FrameMetadata>): FrameMetadata {
  return {
    run_id: "r", sensor: "goes19", index: 1, timestamp: FRAMES[1].timestamp, synthetic: true,
    bbox: [0, 0, 1, 1], coverage_pct: 100, nan_count: 0, pixel_count: 4,
    cloud_class: "convective", cloud_class_basis: "bracketing_observations",
    cloud_class_frames: [0, 2], subsatellite_lon: -75, ...overrides,
  };
}

describe("CloudBadge", () => {
  it("marks a class inferred from bracketing observations visibly", () => {
    render(<CloudBadge meta={meta({})} frames={FRAMES} />);
    expect(screen.getByText("± obs")).toBeTruthy();
    const badge = screen.getByLabelText(/Cloud type convective/);
    expect(badge.getAttribute("aria-label")).toMatch(/00:00 and 00:10/);
    expect(badge.getAttribute("aria-label")).toMatch(/synthetic pixels were not used/);
  });

  it("shows no marker for an observed frame", () => {
    render(
      <CloudBadge
        meta={meta({ index: 0, synthetic: false, cloud_class_basis: "observed", cloud_class_frames: [0, 2] })}
        frames={FRAMES}
      />,
    );
    expect(screen.queryByText("± obs")).toBeNull();
  });

  it("says unclassified outright instead of guessing", () => {
    render(
      <CloudBadge
        meta={meta({ cloud_class: null, cloud_class_basis: "insufficient_observations", cloud_class_frames: [] })}
        frames={FRAMES}
      />,
    );
    expect(screen.getByText("Unclassified")).toBeTruthy();
  });

  it("explains every basis", () => {
    expect(cloudBasisText(meta({ cloud_class_basis: "observed", cloud_class_frames: [0, 2] }), FRAMES))
      .toBe("Classified from observed frames at 00:00, 00:10.");
    expect(cloudBasisText(meta({ cloud_class_basis: "insufficient_observations", cloud_class_frames: [] }), FRAMES))
      .toMatch(/Not classified/);
  });
});
