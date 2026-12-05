// ED-PROTO-FUNKCIJE (prototype assist2.js 56-57): under an answer for "Traženje literature", static search
// links built from the conversation's first question. Client-only: the app opens them, nothing is saved.
import { assistantChatHr } from "./messages.hr";

export const LITERATURE_PURPOSE = "literature_search";

export type SearchLink = { readonly name: string; readonly href: string };

/** The prototype uses the first 120 characters of the conversation's first question as the query,
 *  counted by code point so a character outside the basic plane is never cut in half. */
export function searchLinks(firstQuestion: string): readonly SearchLink[] {
  const q = encodeURIComponent(Array.from(firstQuestion).slice(0, 120).join(""));
  const t = assistantChatHr.search;
  return [
    { name: t.scholar, href: `https://scholar.google.com/scholar?q=${q}` },
    { name: t.hrcak, href: `https://www.google.com/search?q=site%3Ahrcak.srce.hr+${q}` },
    { name: t.crosbi, href: `https://www.google.com/search?q=site%3Acroris.hr+${q}` },
  ];
}
