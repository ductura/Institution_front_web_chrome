// The columns of "Kako je rad nastao": what each session shows, from the sessions the page already reads and, once the record is
// verified, from its words by kind. Pure. A session whose words are not known is drawn by its minutes, never by a guess.
import type { SessionRow } from "../n06/timeline-model";
import { MIX_KINDS, type MixKind, type SessionMix } from "./session-mix";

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

export function columnsOf(rows: readonly SessionRow[], mixes: ReadonlyMap<string, SessionMix> | null, keys: readonly KeyMinute[]): { readonly columns: readonly Column[]; readonly by: "words" | "minutes" } {
  const mixed = rows.map((row) => {
    const mix = mixes?.get(row.from) ?? null;
    if (mix === null) return { parts: null, removed: 0, words: row.words };
    const sum = MIX_KINDS.reduce((n, kind) => n + mix.added[kind], 0);
    // What the server counts and the paragraphs do not hold (a footnote, a table) is no typing: it goes with the other input.
    const rest = Math.max(0, (row.words ?? 0) - sum);
    const parts = MIX_KINDS.flatMap((kind) => {
      const words = mix.added[kind] + (kind === "other" ? rest : 0);
      return words > 0 ? [{ kind, words }] : [];
    });
    return { parts, removed: mix.removed, words: sum + rest };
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
