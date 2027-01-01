// ED-FAK-02: the citation styles of Croatian faculties. The data is made from the pinned Lekta by
// scripts/stilovi-lekta/convert.mjs, and it is printed by Lekta's own renderers, so there is no second engine.
import {
  formatCitation, formatFromSpec, type CitationInput, type CitationResult, type CitationSpec, type CitationStyle,
} from "../../../../../lekta/ductura/stilovi.mjs";
import file from "../../../../../../config/citation-styles/hr-faculties.json";

export type FacultyStyle = Readonly<{
  id: string;
  facultyId: string;
  styleToken: string;
  label: string;
  sourceLabel: string;
  verifiedAt: string | null;
  /** The style was checked for one department: it holds only where the programme's name has these words. */
  scopeProgramContains?: string;
}> &
  (
    | Readonly<{ outcome: "style-pin"; family: CitationStyle }>
    | (Readonly<{ outcome: "custom-spec" }> & Pick<CitationSpec, "authorFormat" | "inText" | "numbering" | "bibliography" | "sourceTypes">)
  );

export const FACULTY_STYLES = file.styles as unknown as readonly FacultyStyle[];

const lower = (text: string): string => text.toLocaleLowerCase("hr");

/** The checked styles of an institution. None: the editor must say so and ask for a choice, never guess one. */
export function facultyStylesFor(facultyId: string, programName = ""): readonly FacultyStyle[] {
  return FACULTY_STYLES.filter(
    (style) =>
      style.facultyId === facultyId &&
      (style.scopeProgramContains === undefined || lower(programName).includes(lower(style.scopeProgramContains))),
  );
}

export function formatFacultyCitation(style: FacultyStyle, input: CitationInput): CitationResult {
  return style.outcome === "style-pin"
    ? formatCitation(input, style.family)
    : formatFromSpec(style as unknown as CitationSpec, input);
}
