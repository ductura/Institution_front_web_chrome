// "Karta podrijetla" (WEB-2158; N-10 km-h): the pure part. The marks have no sum and no calculation. The answer
// decides whether the work has any mark at all and, since NF-NAS-6, carries the server percent of each marked kind
// to the sentence above the text, said with its basis; nothing is added up on the client.
import { provenanceText as t } from "./messages.hr";

/**
 * The origin kinds that put a mark on the map: paste, import, transfer from the assistant (prototype) and the match
 * with an answer of the Asistent, which the marked text names in words (PG-2, WEB-NF5-KARTA).
 */
export const MARKED_KINDS = ["pasted_known", "pasted_unknown", "imported_file", "assistant_inserted", "assistant_match"] as const;

export type ProvenancePart = { readonly kind: string; readonly percent: number };

export type MarkedKind = (typeof MARKED_KINDS)[number];

/**
 * NF-NAS-6 (D-316): the percent of every marked kind with text, as the server gave it, so the sentence above the
 * text can say it with its basis. Typed text is not carried; nothing is added up here.
 */
export type MarkedPercents = Partial<Record<MarkedKind, number>>;

export type ProvenanceRead =
  | { readonly kind: "marked"; readonly percents?: MarkedPercents }
  | { readonly kind: "noMarks" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

export type ProvenanceState = ProvenanceRead | { readonly kind: "loading" };

/** "bez-oznaka" when no part of a marked kind has any text; a share below one percent is still a mark. */
export function readOfParts(parts: readonly ProvenancePart[]): ProvenanceRead {
  const percents: MarkedPercents = Object.fromEntries(parts
    .filter((part) => (MARKED_KINDS as readonly string[]).includes(part.kind) && part.percent > 0)
    .map((part) => [part.kind, part.percent]));
  return Object.keys(percents).length > 0 ? { kind: "marked", percents } : { kind: "noMarks" };
}

/** The two switches: "Podrijetlo teksta" is on by default; "Napisano u Ducturi" only counts while it is. */
export type MapSwitches = { readonly origin: boolean; readonly typed: boolean };
export const DEFAULT_SWITCHES: MapSwitches = { origin: true, typed: false };

export const typedShown = (s: MapSwitches): boolean => s.origin && s.typed;

export type LegendItem = { readonly key: "paste" | "ai" | "imp" | "teach" | "open" | "typed"; readonly label: string };

/** The legend in the order of the prototype; "napisano u Ducturi" only while both switches are on. */
export function legendItems(s: MapSwitches): readonly LegendItem[] {
  const items: LegendItem[] = [
    { key: "paste", label: t.legendPaste },
    { key: "ai", label: t.legendAi },
    { key: "imp", label: t.legendImport },
    { key: "teach", label: t.legendTeacher },
    { key: "open", label: t.legendOpen },
  ];
  return typedShown(s) ? [...items, { key: "typed", label: t.legendTyped }] : items;
}
