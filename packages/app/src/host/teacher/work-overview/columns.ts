// The columns of "Kako je rad nastao": what each session shows, from the sessions the page already reads and, once the record is
// verified, from its words by kind. Pure. A session whose words are not known is drawn by its minutes, never by a guess.
import type { SessionRow } from "../n06/timeline-model";
import { MIX_KINDS, sessionKeys, type MixKind, type SessionMix } from "./session-mix";

export type EventKind = "paste" | "import" | "assistant" | "restore";
export type KeyMinute = { readonly kind: "import" | "ai-transfer"; readonly at: string };
export type Column = {
  readonly row: SessionRow;
  readonly events: readonly EventKind[];
  /** The parts from the bottom up; null while the record is not read or cannot be: the column then has one plain part. */
  readonly parts: readonly { readonly kind: MixKind; readonly words: number }[] | null;
  readonly removed: number;
  /** Percent of the tallest column. */
  readonly height: number;
  /** Percent of the largest removal; 0 for none. */
  readonly depth: number;
};

const within = (row: SessionRow, iso: string): boolean => {
  const at = Date.parse(iso);
  return at >= Date.parse(row.from) && at <= Date.parse(row.to);
};

/** The parts brought down to `total`, each by the same share; what rounding leaves goes to those that lost the most by it. */
function fitted(parts: readonly { readonly kind: MixKind; readonly words: number }[], total: number) {
  const sum = parts.reduce((n, p) => n + p.words, 0);
  if (sum <= total) return parts;
  const exact = parts.map((p) => (p.words * total) / sum), down = exact.map(Math.floor);
  const lost = exact.map((x, i) => ({ i, by: x - down[i]! })).sort((a, b) => b.by - a.by);
  for (const { i } of lost.slice(0, total - down.reduce((n, x) => n + x, 0))) down[i]! += 1;
  return parts.map((p, i) => ({ kind: p.kind, words: down[i]! })).filter((p) => p.words > 0);
}

/**
 * The server's count of words is the one the page states, so the parts always add up to it and what was taken out is its own
 * figure (`removed`, by the order of `rows`): the paragraphs of the record hold neither notes nor the breaks of a line.
 */
export function columnsOf(rows: readonly SessionRow[], mixes: ReadonlyMap<string, SessionMix> | null, keys: readonly KeyMinute[], removed: readonly (number | null)[] = []): { readonly columns: readonly Column[]; readonly by: "words" | "minutes" } {
  const names = sessionKeys(rows.map((row) => row.from));
  const mixed = rows.map((row, i) => {
    const mix = mixes?.get(names[i]!) ?? null;
    if (mix === null) return { parts: null, removed: removed[i] ?? 0, words: row.words };
    const sum = MIX_KINDS.reduce((n, kind) => n + mix.added[kind], 0);
    // What the server counts and the paragraphs do not hold (a footnote, a table) is no typing: it goes with the other input.
    const rest = Math.max(0, (row.words ?? 0) - sum);
    const parts = MIX_KINDS.flatMap((kind) => {
      const words = mix.added[kind] + (kind === "other" ? rest : 0);
      return words > 0 ? [{ kind, words }] : [];
    });
    return { parts: row.words === null ? parts : fitted(parts, row.words), removed: removed[i] ?? mix.removed, words: row.words ?? sum };
  });
  const by = mixed.every((m) => m.words !== null) ? "words" : "minutes";
  const sizes = mixed.map((m, i) => (by === "words" ? m.words! : rows[i]!.minutes));
  const top = Math.max(1, ...sizes), deep = Math.max(1, ...mixed.map((m) => m.removed));
  return {
    by,
    columns: rows.map((row, i) => {
      const events: EventKind[] = [];
      if (keys.some((k) => k.kind === "import" && within(row, k.at))) events.push("import");
      if (row.pastes.length > 0) events.push("paste");
      if (keys.some((k) => k.kind === "ai-transfer" && within(row, k.at))) events.push("assistant");
      if (row.restored) events.push("restore");
      return { row, events, parts: mixed[i]!.parts, removed: mixed[i]!.removed, height: (sizes[i]! / top) * 100, depth: (mixed[i]!.removed / deep) * 100 };
    }),
  };
}
