import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { LIMITATIONS, LIMITATIONS_INTRO } from "./content";
import { Limitations } from "./Limitations";

afterEach(cleanup);

test("renders every limitation with its number, title, explanation, status and doc", () => {
  render(<Limitations />);
  expect(screen.getByRole("heading", { name: LIMITATIONS_INTRO.headline })).toBeTruthy();
  for (const item of LIMITATIONS) {
    expect(screen.getByText(item.number)).toBeTruthy();
    expect(screen.getByRole("heading", { name: item.title })).toBeTruthy();
    expect(screen.getByText(item.explanation)).toBeTruthy();
    expect(screen.getByText(item.status)).toBeTruthy();
    expect(screen.getByText(item.doc)).toBeTruthy();
  }
});
