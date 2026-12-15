// Legend click behaviour, kept as a pure function so it can be tested without a
// real Chart.js instance (the library is bundled, not global).

export type LegendTarget = {
  count: number;
  isVisible: (index: number) => boolean;
  setVisible: (index: number, visible: boolean) => void;
};

/**
 * Plain click toggles one series. Shift-click isolates it -- and shift-clicking a
 * series that is already the only visible one restores the rest, so the gesture
 * can always be undone with itself.
 */
export function applyLegendClick(target: LegendTarget, index: number, shift: boolean): void {
  if (!shift) {
    target.setVisible(index, !target.isVisible(index));
    return;
  }
  let alreadyIsolated = true;
  for (let i = 0; i < target.count; i += 1) {
    if (target.isVisible(i) !== (i === index)) {
      alreadyIsolated = false;
      break;
    }
  }
  for (let i = 0; i < target.count; i += 1) {
    target.setVisible(i, alreadyIsolated || i === index);
  }
}
