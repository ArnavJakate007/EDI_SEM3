import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Badge, Button, Card, Metric, Panel, SegmentedControl } from "./ui";
import { CloudBadge, cloudBasisText } from "./CloudBadge";
import type { FrameMetadata, ManifestFrame } from "../lib/api";

afterEach(cleanup);

describe("UI primitives", () => {
  it("a button is a real button with a variant class", () => {
    render(<Button variant="primary">Go</Button>);
    const b = screen.getByRole("button", { name: "Go" });
    expect(b.className).toContain("btn");
    expect(b.className).toContain("btn--primary");
    expect(b.getAttribute("type")).toBe("button");
  });

  it("a toggled button exposes aria-pressed", () => {
    render(<Button pressed>On</Button>);
    expect(screen.getByRole("button", { name: "On" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("renders a link when given href", () => {
    render(<Button href="/x.nc">Download</Button>);
    expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toBe("/x.nc");
  });

  it("badges are static unless clickable", () => {
    const onClick = vi.fn();
    const { rerender } = render(<Badge>Idle</Badge>);
    expect(screen.queryByRole("button")).toBeNull();
    rerender(<Badge onClick={onClick}>Live</Badge>);
    fireEvent.click(screen.getByRole("button", { name: "Live" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("a toned badge carries its state dot", () => {
    const { container } = render(<Badge tone="synthetic" dot>Synthetic</Badge>);
    expect(container.querySelector(".badge--synthetic")).not.toBeNull();
    expect(container.querySelector(".status-dot--synthetic")).not.toBeNull();
  });

  it("panels and cards are plain surfaces with a heading", () => {
    const { container } = render(
      <>
        <Panel title="P">x</Panel>
        <Card title="C">y</Card>
      </>,
    );
    expect(container.querySelector(".panel")).not.toBeNull();
    expect(container.querySelector(".card")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "P" })).toBeTruthy();
  });

  it("a metric is a number and its label, with no box", () => {
    const { container } = render(<Metric label="Observed" value={7} accent />);
    expect(screen.getByText("7")).toBeTruthy();
    expect(screen.getByText("Observed")).toBeTruthy();
    expect(container.querySelector(".metric__value--accent")).not.toBeNull();
    expect(container.querySelector(".card")).toBeNull();
  });
});

describe("SegmentedControl", () => {
  const options = [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
    { value: "c", label: "C", unavailable: "no data for c" },
  ];

  it("marks exactly one option as chosen", () => {
    render(<SegmentedControl label="Pick" value="a" options={options} onChange={() => {}} />);
    const radios = screen.getAllByRole("radio");
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
    expect(screen.getByRole("radiogroup", { name: "Pick" })).toBeTruthy();
  });

  it("reports why an option cannot be chosen, and refuses it", () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Pick" value="a" options={options} onChange={onChange} />);
    const disabled = screen.getByRole("radio", { name: "C" });
    expect(disabled.getAttribute("aria-disabled")).toBe("true");
    expect(disabled.getAttribute("title")).toBe("no data for c");
    fireEvent.click(disabled);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("selects on click and moves with the arrow keys, skipping the unavailable", () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Pick" value="a" options={options} onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "B" }));
    expect(onChange).toHaveBeenCalledWith("b");

    fireEvent.keyDown(screen.getByRole("radio", { name: "A" }), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("b");
    fireEvent.keyDown(screen.getByRole("radio", { name: "A" }), { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("b");   // wraps past the disabled "c"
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
