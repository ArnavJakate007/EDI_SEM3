import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { GROUND_PHOTO_DISCLAIMER, OBSERVATION_GAP_INTRO, REGION_EXAMPLES } from "./content";
import { DisasterStory } from "./DisasterStory";

afterEach(cleanup);

test("renders the headline, intro, both region compositions, and the ground-photo disclaimer", () => {
  render(<DisasterStory />);
  // The headline is split into per-word spans for the GSAP reveal, and is
  // visually uppercased via CSS (text-transform), which some accessible-name
  // computations fold in -- so compare textContent directly rather than via
  // getByRole's `name` option, to stay independent of that CSS state.
  const heading = screen.getByRole("heading", { level: 2 });
  expect(heading.textContent).toBe(OBSERVATION_GAP_INTRO.headline);
  expect(screen.getByText(OBSERVATION_GAP_INTRO.body)).toBeTruthy();
  for (const region of REGION_EXAMPLES) {
    expect(screen.getByRole("heading", { name: region.place })).toBeTruthy();
    expect(screen.getByText(region.label)).toBeTruthy();
    expect(screen.getByText(region.description)).toBeTruthy();
  }
  expect(screen.getByText(GROUND_PHOTO_DISCLAIMER)).toBeTruthy();
});

test("renders no carousel arrows or counters", () => {
  render(<DisasterStory />);
  expect(screen.queryByText(/^\d+\s*\/\s*\d+$/)).toBeNull();
  expect(screen.queryByLabelText("Next photo")).toBeNull();
  expect(screen.queryByLabelText("Previous photo")).toBeNull();
});
