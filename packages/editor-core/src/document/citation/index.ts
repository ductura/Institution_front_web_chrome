export { deriveBibliography, formatCitation, type Bibliography, type BibliographyEntry } from "./bibliography";
export {
  assignYearSuffixes,
  formatBibliographyEntry,
  formatCitationInText,
  formatInText,
  formatNumericCitation,
  listByAuthor,
  normalizePages,
  sortBibliography,
} from "./format";
export { formatIeeeBibliographyEntry } from "./ieee";
export { formatNumberedBibliographyEntry } from "./numbered";
export { citingBlocks, type CitingBlock } from "./citing-blocks";
export { cellSourceText, deriveFootnoteNotes, FOOTNOTE_LABELS, type FootnoteNote, type FootnoteNoteKind } from "./footnote-notes";
export { footnoteWords, withFootnoteContent, type FootnoteLike } from "./footnote-words";
export { compareInList } from "./order";
export { CitationStyleError, parseCitationStyle, type CitationStyle } from "./style";
export * from "./types";

// A style comes from the record of an institution (src/domain/institution-config,
// M2.12-P02), never from a default here.
