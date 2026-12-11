import type { ReactNode } from "react";

/** The dashboard's one icon set: 16px line drawings in currentColor, always decorative. */
const PATHS: Record<string, ReactNode> = {
  runs: <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />,
  frame: <><rect x="2.5" y="2.5" width="11" height="11" /><path d="M9 2.5v11" /></>,
  download: <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />,
  monitor: <path d="M1.5 8.5h3l1.5-4 3 8 1.5-4h4" />,
  focus: <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />,
  close: <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />,
  collapse: <path d="M3.5 6 8 10.5 12.5 6" />,
  expand: <path d="M3.5 10 8 5.5l4.5 4.5" />,
  first: <path d="M3.5 3v10M12.5 3.5 6.5 8l6 4.5Z" />,
  prev: <path d="M11 3.5 5 8l6 4.5Z" />,
  next: <path d="M5 3.5 11 8l-6 4.5Z" />,
  last: <path d="M12.5 3v10M3.5 3.5 9.5 8l-6 4.5Z" />,
  play: <path d="M4.5 3v10l8.5-5Z" />,
  pause: <path d="M5 3v10M11 3v10" />,
  pan: <path d="M8 1.5v13M1.5 8h13M8 1.5 6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2" />,
  select: <path d="M2.5 2.5h3M7.5 2.5h1M10.5 2.5h3v3M13.5 7.5v1M13.5 10.5v3h-3M8.5 13.5h-1M5.5 13.5h-3v-3M2.5 8.5v-1M2.5 5.5v-3" />,
  inspect: <><circle cx="8" cy="8" r="4.5" /><path d="M8 1v3M8 12v3M1 8h3M12 8h3" /></>,
  record: <circle cx="8" cy="8" r="4.5" />,
  stop: <rect x="4" y="4" width="8" height="8" />,
  theme: <><circle cx="8" cy="8" r="5.5" /><path d="M8 2.5v11" /></>,
  diamond: <path d="M8 2.5 13.5 8 8 13.5 2.5 8Z" />,
  arrow: <path d="M2.5 8h11M9.5 4l4 4-4 4" />,
};

export type IconName = keyof typeof PATHS;

const FILLED = new Set(["first", "prev", "next", "last", "play", "record", "stop", "diamond"]);

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      focusable="false"
      fill={FILLED.has(name) ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
    >
      {PATHS[name]}
    </svg>
  );
}
