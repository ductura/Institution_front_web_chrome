// LM-D7-WEB: the source form's draft as the input of Lekta's formatter. A mapping only; how a citation looks is Lekta's.
import type { SourceDraft } from "@ductura/ui";

import type { CitationInput } from "./lekta-faculty-style.mjs";

// Lekta reads authors from one string split at ";" and ",", so an organisation's own punctuation is held aside
// while it is formatted and put back afterwards.
const COMMA = "\uE000";
const SEMICOLON = "\uE001";

export const restore = (text: string): string => text.replaceAll(COMMA, ",").replaceAll(SEMICOLON, ";");
const hold = (text: string) => text.replaceAll(",", COMMA).replaceAll(";", SEMICOLON);

/** "Prezime, Ime"; the trailing comma of a name alone keeps Lekta from splitting it into a first and a last name. */
function authorOf(author: SourceDraft["authors"][number]): string {
  return author.kind === "person" ? `${hold(author.family)}, ${hold(author.given)}` : `${hold(author.name)},`;
}

export function citationInputOf(draft: SourceDraft, doi?: string): CitationInput {
  const common = {
    authors: draft.authors.map(authorOf).join("; "),
    title: draft.title,
    // The catalogue may not know the year; the draft then has none and the formatter reports it as missing.
    year: Number.isFinite(draft.year) ? String(draft.year) : "",
    ...(doi === undefined ? {} : { doi }),
  };
  if (draft.type === "article") {
    return {
      ...common, type: "clanak", container: draft.journal,
      volume: draft.volume ?? "", issue: draft.issue ?? "", pages: draft.pages ?? "",
    };
  }
  if (draft.type === "web") return { ...common, type: "mrezni", url: draft.url, accessed: draft.accessed };
  const publication = { place: draft.place, publisher: draft.publisher };
  if (draft.type === "book") return { ...common, ...publication, type: "knjiga" };
  return {
    ...common, ...publication, type: "poglavlje", container: draft.bookTitle, pages: draft.pages ?? "",
    editor: draft.editors.map((e) => `${e.given} ${e.family}`.trim()).join("; "),
  };
}
