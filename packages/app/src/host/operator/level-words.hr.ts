import type { Status, Tone } from "@ductura/ui";

/**
 * The state of a measured value in words, the same on every operator board (OP-PLOCICE-STANJA). The colour of a
 * state never stands alone: a tile, a gauge or a chart that takes a `tone` takes this word as its `state`.
 */
export const LEVEL_WORDS = { ok: "U redu", medium: "Srednje", high: "Visoko", critical: "Kritično" } as const satisfies Record<Tone, string>;

/**
 * What a check of a connection or a part of the system found, in words. The keys are the values the server sends;
 * `statusOf` says which sign (`StatusMark`) stands beside each.
 */
export const STATUS_WORDS = {
  ok: "Radi",
  nedostupno: "Nedostupno",
  nije_konfigurirano: "Nije postavljeno",
  nije_provjereno: "Nije provjereno",
} as const;

export type CheckState = keyof typeof STATUS_WORDS;

/** How a checked state reads at a glance: it works, it is broken, or nothing is known. */
export function statusOf(state: CheckState): Status {
  if (state === "ok") return "ok";
  return state === "nedostupno" ? "down" : "unknown";
}

/** The word for a state, nothing when the state is not known. */
export function levelWord(level: Tone | undefined): string | undefined {
  return level ? LEVEL_WORDS[level] : undefined;
}
