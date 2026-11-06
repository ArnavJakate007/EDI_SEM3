import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { UncertaintyHeatmap } from "./UncertaintyHeatmap";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("shows a loading state, then the real frame image, while the live field is fetched", () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {}))); // never resolves
  render(<UncertaintyHeatmap />);
  expect(screen.getByText(/Loading the model's real per-pixel/)).toBeTruthy();
  const img = screen.getByAltText(/Real GOES-19 synthetic frame/) as HTMLImageElement;
  expect(img.src).toContain("/api/runs/goes19-variance/frames/1.png");
});

test("falls back to an honest unavailable message if the backend can't be reached", async () => {
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: false } as Response)));
  render(<UncertaintyHeatmap />);
  await waitFor(() => {
    expect(screen.getByText(/Live σ field unavailable/)).toBeTruthy();
  });
});
