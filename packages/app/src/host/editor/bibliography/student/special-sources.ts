import { formatFromSpec, type FacultySpec } from "./special-lekta.mjs";

/**
 * Theses and legislation, rendered by the faculty's verified specification. The server does not accept these types
 * yet, so nothing offers them: the field names follow the proposed contract and change with it.
 */
export type SpecialSource = { title: string; authors?: string[]; year?: number; pages?: string } & (
  | { type: "thesis"; institution?: string; place?: string; thesisKind?: string }
  | { type: "legislation"; gazette?: string; gazetteIssue?: string }
);

const lektaType = { thesis: "zavrsni", legislation: "propis" } as const;

/** Null when the faculty's specification has no rule for the type: no format is invented for it. */
export function formatSpecialSource(spec: FacultySpec, source: SpecialSource) {
  const type = lektaType[source.type];
  if (!spec.sourceTypes.some((rule) => rule.type === type)) return null;
  const own =
    source.type === "thesis"
      ? { institution: source.institution, place: source.place, workKind: source.thesisKind }
      : { container: source.gazette, issue: source.gazetteIssue };
  const { citation, inText, missing } = formatFromSpec(spec, {
    type,
    title: source.title,
    authors: source.authors?.join("\n"),
    year: source.year?.toString(),
    pages: source.pages,
    ...own,
  });
  return { citation, inText, missing };
}
