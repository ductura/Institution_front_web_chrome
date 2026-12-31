/** A verified faculty specification (packages/lekta/data/tools/citation-specs/verified). */
export type FacultySpec = { facultyId: string; sourceTypes: { type: string }[] };
/** Lekta's render of one record; `missing` names the fields the faculty asks for and the record has not. */
export function formatFromSpec(
  spec: FacultySpec,
  input: Record<string, string | undefined> & { type: string },
): { citation: string; inText: string; missing: string[] };
