import type { Tone } from "@ductura/ui";

/**
 * The state of a measured value in words, the same on every operator board (OP-PLOCICE-STANJA). The colour of a
 * state never stands alone: a tile, a gauge or a chart that takes a `tone` takes this word as its `state`.
 */
export const LEVEL_WORDS = { ok: "U redu", medium: "Srednje", high: "Visoko", critical: "Kritično" } as const satisfies Record<Tone, string>;

/** The word for a state, nothing when the state is not known. */
export function levelWord(level: Tone | undefined): string | undefined {
  return level ? LEVEL_WORDS[level] : undefined;
}
