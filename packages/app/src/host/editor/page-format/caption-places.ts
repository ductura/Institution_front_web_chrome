import type { FacultyRules } from "../format-check/format-rules-port";

export type CaptionPlaces = {
  readonly table: "above" | "below"; readonly figure: "above" | "below";
  /** A line around every cell, or only three: above, under the heading row and below. */
  readonly tableLines: "grid" | "three";
};
/** The usual look: a table's title above it, a picture's under it, and a line around every cell. */
export const USUAL_CAPTIONS: CaptionPlaces = { table: "above", figure: "below", tableLines: "grid" };

const bag = (value: unknown): Record<string, unknown> => (typeof value === "object" && value !== null ? value as Record<string, unknown> : {});

/** Where the faculty's confirmed rules put the titles, read as the server's Word file reads them (captionsOf,
 * faculty-page.ts): rules that disagree, or name no place, leave the usual one. */
export function captionPlacesOf(faculty: FacultyRules | null): CaptionPlaces {
  if (!faculty) return USUAL_CAPTIONS;
  const named = (part: string) => faculty.rules.filter((rule) => rule.status === "verified" && rule.ruleId.startsWith(`${faculty.profileId}--element-${part}`)).map((rule) => bag(rule.value));
  const places = named("caption").map((value) => bag(value.captionPosition));
  const lines = named("table-lines");
  const only = (what: "table" | "figure", place: "above" | "below") => {
    const said = places.map((at) => at[what]).filter((at) => at !== undefined && at !== null);
    return said.length > 0 && said.every((at) => at === place);
  };
  return {
    table: only("table", "below") ? "below" : "above", figure: only("figure", "above") ? "above" : "below",
    tableLines: lines.length > 0 && lines.every((value) => value.tableLines === "three") ? "three" : "grid",
  };
}
