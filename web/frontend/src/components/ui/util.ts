export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/** Semantic states, shared by badges and status dots. */
export type Tone =
  | "neutral" | "observed" | "synthetic" | "success" | "warning" | "error" | "info" | "outline";
