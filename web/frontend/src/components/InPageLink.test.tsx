import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { InPageLink } from "./InPageLink";

afterEach(cleanup);

describe("InPageLink", () => {
  it("moves focus to its target without changing the URL", () => {
    window.location.hash = "#/dashboard";
    render(
      <>
        <InPageLink targetId="main">Skip to player</InPageLink>
        <main id="main">Player</main>
      </>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Skip to player" }));
    expect(document.activeElement).toBe(screen.getByRole("main"));
    expect(window.location.hash).toBe("#/dashboard");
  });

  it("leaves a modified click to the browser", () => {
    render(
      <>
        <InPageLink targetId="main">Skip</InPageLink>
        <main id="main">Player</main>
      </>,
    );
    const link = screen.getByRole("link", { name: "Skip" });
    const notPrevented = fireEvent.click(link, { ctrlKey: true });
    expect(notPrevented).toBe(true);
    expect(document.activeElement).not.toBe(screen.getByRole("main"));
  });
});
