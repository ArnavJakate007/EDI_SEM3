import { describe, expect, it } from "vitest";
import { applyLegendClick, type LegendTarget } from "./legend";

function target(visible: boolean[]): LegendTarget & { visible: boolean[] } {
  const state = { visible: [...visible] };
  return {
    ...state,
    count: visible.length,
    isVisible: (i: number) => state.visible[i],
    setVisible: (i: number, v: boolean) => { state.visible[i] = v; },
    get visibleNow() { return state.visible; },
  } as never;
}

describe("legend clicks", () => {
  it("toggles one series on a plain click", () => {
    const t = target([true, true, true]);
    applyLegendClick(t, 1, false);
    expect([0, 1, 2].map(t.isVisible)).toEqual([true, false, true]);
    applyLegendClick(t, 1, false);
    expect([0, 1, 2].map(t.isVisible)).toEqual([true, true, true]);
  });

  it("isolates a series on shift-click", () => {
    const t = target([true, true, true]);
    applyLegendClick(t, 2, true);
    expect([0, 1, 2].map(t.isVisible)).toEqual([false, false, true]);
  });

  it("shift-clicking the isolated series restores the rest", () => {
    const t = target([false, false, true]);
    applyLegendClick(t, 2, true);
    expect([0, 1, 2].map(t.isVisible)).toEqual([true, true, true]);
  });
});
