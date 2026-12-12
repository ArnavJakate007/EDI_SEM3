import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Overlay } from "./Overlay";

afterEach(cleanup);

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>Open runs</button>
      <a href="#behind">Behind the drawer</a>
      <Overlay open={open} onClose={() => setOpen(false)} title="Runs" variant="drawer">
        <button type="button">First run</button>
        <button type="button">Last run</button>
      </Overlay>
    </div>
  );
}

describe("Overlay (aria-modal)", () => {
  it("keeps Tab inside the dialog, wrapping both ways", () => {
    render(<Page />);
    fireEvent.click(screen.getByRole("button", { name: "Open runs" }));
    const close = screen.getByRole("button", { name: "Close Runs" });
    const last = screen.getByRole("button", { name: "Last run" });

    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it("makes the page behind inert while open and restores it on close", () => {
    render(<Page />);
    const opener = screen.getByRole("button", { name: "Open runs" });
    opener.focus();                 // a real click focuses the button; jsdom's does not
    fireEvent.click(opener);
    const behind = screen.getByText("Behind the drawer");
    expect(behind.closest("[inert]")).not.toBeNull();
    expect(screen.getByRole("dialog").closest("[inert]")).toBeNull();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(behind.closest("[inert]")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
