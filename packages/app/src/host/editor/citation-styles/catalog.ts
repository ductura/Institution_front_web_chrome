// WEB-V20-STIL-ODABIR: the citation styles this build can format with, keyed by the ids of the server catalogue
// (citation.style). `fusnote` (footnote system) has no style file, so it and any unknown id give null.
import { parseCitationStyle, type CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import apaFile from "../../../../../../config/citation-styles/apa.json";
import chicagoFile from "../../../../../../config/citation-styles/chicago.json";
import ieeeFile from "../../../../../../config/citation-styles/ieee.json";
import vancouverFile from "../../../../../../config/citation-styles/vancouver.json";
import fpzgFile from "../../../../../../config/faculties/fpzg/citation.json";
import harvardFile from "../../../../../../config/citation-styles/harvard.json";
import iso690File from "../../../../../../config/citation-styles/iso690.json";
import { citationStyleText } from "./messages.hr";

const ON_SERVER = ["fpzg", "apa", "chicago", "ieee", "vancouver"] as const;
export const STYLE_IDS = [...ON_SERVER, "harvard", "iso690"] as const;
export type StyleId = (typeof STYLE_IDS)[number];

/** Styles this client may send, also used to build the student's choices. */
export const SERVER_STYLE_IDS = [...ON_SERVER, "fusnote"] as const;

/** The server id of the footnote system: no style file of its own, notes are derived (deriveFootnoteNotes). */
export const FOOTNOTE_STYLE_ID = "fusnote";

export const DEFAULT_STYLE_ID: StyleId = "fpzg";

/** What the footnote system words its notes and its list with: the default style, without the letters of the year. */
export const footnoteStyle = (): CitationStyle => ({ ...STYLES[DEFAULT_STYLE_ID], yearLetters: false });

const STYLES: Readonly<Record<StyleId, CitationStyle>> = Object.freeze({
  fpzg: parseCitationStyle(fpzgFile),
  apa: parseCitationStyle(apaFile),
  chicago: parseCitationStyle(chicagoFile),
  ieee: parseCitationStyle(ieeeFile),
  vancouver: parseCitationStyle(vancouverFile),
  harvard: parseCitationStyle(harvardFile),
  iso690: parseCitationStyle(iso690File),
});

export const isStyleId = (id: unknown): id is StyleId =>
  typeof id === "string" && Object.prototype.hasOwnProperty.call(STYLES, id);

// ED-FAK-02: readers may receive both styles before the server takes them on writes.
export type ReceivedStyleId = StyleId | typeof FOOTNOTE_STYLE_ID;
export const isReceivedStyleId = (id: unknown): id is ReceivedStyleId => id === FOOTNOTE_STYLE_ID || isStyleId(id);

/** The style of `id`, or null for `fusnote` and for anything that is not an id of this catalogue. */
export function citationStyleOf(id: unknown): CitationStyle | null {
  return isStyleId(id) ? STYLES[id] : null;
}

export const styleNameOf = (id: StyleId): string => citationStyleText.names[id];
