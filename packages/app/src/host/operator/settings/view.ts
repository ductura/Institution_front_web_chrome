import type { Catalogue, LevelValues, SettingBound, SettingValue, ShownLevel } from "./read";

type Definition = Catalogue["keys"][number];

/** One key of one level as the page shows it: what holds now, where it comes from, and what may be entered. */
export type SettingRow = {
  key: string;
  /** The catalogue's group ("display", "notifications", ...), null for a key without one. */
  group: string | null;
  kind: Definition["kind"];
  /** The value that holds for the caller now: the level's own row, else what it inherits, else the default. */
  value: SettingValue;
  /** "own" when the level holds its own row; otherwise the source the value comes from. */
  source: "own" | "default" | ShownLevel | "course" | "system";
  /** The level's own row's bound, sent back unchanged on a save. */
  bound: SettingBound;
  /** The narrowest limits a new value must keep: the catalogue's and a higher level's bound. */
  min: number | null;
  max: number | null;
  /** A higher level locked the key: the page shows it but offers no change. */
  locked: boolean;
  options: readonly string[];
};

const higherBound = (bound: SettingBound): { min: number | null; max: number | null; locked: boolean } => {
  if (bound === null) return { min: null, max: null, locked: false };
  if ("locked" in bound) return { min: null, max: null, locked: true };
  return { min: bound.min ?? null, max: bound.max ?? null, locked: false };
};

const tighter = (a: number | null, b: number | null, pick: (x: number, y: number) => number): number | null =>
  a === null ? b : b === null ? a : pick(a, b);

/**
 * The rows of one level, in catalogue order: only the keys the catalogue allows at that level (a key of another
 * level is never offered, so the page never asks for a change the server would refuse with 422).
 */
export function rowsOf(catalogue: Catalogue, level: ShownLevel, values: LevelValues): SettingRow[] {
  return catalogue.keys
    .filter((definition) => (definition.levels as readonly string[]).includes(level))
    .map((definition) => {
      const own = values.values.find((row) => row.key === definition.key);
      const inherited = values.inherited.find((row) => row.key === definition.key);
      const above = higherBound(inherited?.bound ?? null);
      const value = own !== undefined && own.value !== null ? own.value : inherited?.value ?? definition.default;
      return {
        key: definition.key,
        group: definition.group ?? null,
        kind: definition.kind,
        value,
        source: own !== undefined && own.value !== null ? "own" : inherited?.source ?? "default",
        bound: own?.bound ?? null,
        min: tighter(definition.min ?? null, above.min, Math.max),
        max: tighter(definition.max ?? null, above.max, Math.min),
        locked: above.locked,
        options: definition.values ?? [],
      };
    });
}

export type Parsed = { ok: true; value: number } | { ok: false; reason: "not_integer" | "out_of_range" };

/** A typed whole number within the row's limits; anything else is refused before the server is asked. */
export function parseInteger(row: Pick<SettingRow, "min" | "max">, text: string): Parsed {
  const trimmed = text.trim();
  if (!/^-?\d{1,9}$/.test(trimmed)) return { ok: false, reason: "not_integer" };
  const value = Number(trimmed);
  if ((row.min !== null && value < row.min) || (row.max !== null && value > row.max)) return { ok: false, reason: "out_of_range" };
  return { ok: true, value };
}

/**
 * Keys this page does not offer: e-mail notifications are held until after the pilot (P-17 / NZ-9), so a switch
 * for them would promise something that is not sent.
 */
export const HELD_KEYS: readonly string[] = ["notifications.email"];
/** The per-kind e-mail switches the catalogue now carries (notifications.email.rokovi, ...) are held for the same reason. */
const HELD_PREFIXES: readonly string[] = ["notifications.email."];
const isHeld = (key: string): boolean => HELD_KEYS.includes(key) || HELD_PREFIXES.some((prefix) => key.startsWith(prefix));

/** The network keys of a level: the only ones this page offers at the institution's level. */
export function networkRows(rows: readonly SettingRow[]): SettingRow[] {
  return rows.filter((row) => row.key.startsWith("network."));
}

export function shownRows(rows: readonly SettingRow[]): SettingRow[] {
  return rows.filter((row) => !isHeld(row.key));
}

/** The rows by the catalogue's group, both in catalogue order. */
export function grouped(rows: readonly SettingRow[]): { group: string | null; rows: SettingRow[] }[] {
  const groups = new Map<string | null, SettingRow[]>();
  for (const row of rows) groups.set(row.group, [...(groups.get(row.group) ?? []), row]);
  return [...groups].map(([group, members]) => ({ group, rows: members }));
}
