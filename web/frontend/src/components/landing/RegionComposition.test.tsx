import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import type { RegionExample } from "./content";
import { RegionComposition, type RegionImage } from "./RegionComposition";

afterEach(cleanup);

const region: RegionExample = {
  number: "01", place: "Testland", label: "Test label", description: "Test description.",
};
const images: RegionImage[] = [
  { src: "/a.jpg", alt: "Photo A" },
  { src: "/b.jpg", alt: "Photo B" },
  { src: "/c.jpg", alt: "Photo C" },
];

test("shows the first image as dominant, the other two as supporting thumbnails", () => {
  render(<RegionComposition region={region} images={images} />);
  expect(screen.getByRole("img", { name: "Photo A" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Show photo: Photo B" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Show photo: Photo C" })).toBeTruthy();
});

test("clicking a supporting thumbnail swaps it into the dominant slot", () => {
  render(<RegionComposition region={region} images={images} />);
  fireEvent.click(screen.getByRole("button", { name: "Show photo: Photo B" }));
  expect(screen.getByRole("button", { name: "Show photo: Photo A" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Show photo: Photo C" })).toBeTruthy();
});
