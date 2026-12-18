import { CitationInputError } from "./types";
import { formatNumberedBibliographyEntry as formatNumberedBase } from "./format";
import { formatIeeeBibliographyEntry } from "./ieee";
import type { CitationStyle } from "./style";
import type { Source } from "./types";

/** The style whose list line is the IEEE form (see ./ieee); every other style keeps the shared line. */
const IEEE_FACULTY = "ieee";

/** A list entry led by its number: `[3] ...` or `3. ...`. The IEEE style has its own line; the others are unchanged. */
export function formatNumberedBibliographyEntry(number: number, source: Source, style: CitationStyle): string {
  if (style.faculty !== IEEE_FACULTY) return formatNumberedBase(number, source, style);
  if (style.numeric === undefined) throw new CitationInputError("the style is not numeric");
  const marker = style.numeric.listMarker === "bracket" ? `[${number}]` : `${number}.`;
  return `${marker} ${formatIeeeBibliographyEntry(source, style)}`;
}
