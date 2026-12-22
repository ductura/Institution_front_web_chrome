// LM-D7-WEB: what one typed or pasted entry is. DOI and ISBN are the existing quick source's own parser; a pasted
// reference is read by Lekta's parser (./lekta-faculty-style.mjs). Nothing here makes a request.
import { parseIdentifier, type Identifier } from "@/components/editor/sources/quick-source/identifier";

export type Catalogue = "hrcak" | "crosbi";

export type Entry =
  | { readonly kind: "identifier"; readonly identifier: Identifier }
  /** A record's page in Hrčak or CROSBI: the server reads only DOI and ISBN, so the page is not fetched. */
  | { readonly kind: "catalogue-link"; readonly catalogue: Catalogue }
  | { readonly kind: "reference"; readonly text: string }
  | { readonly kind: "invalid" };

export const REFERENCE_MAX = 2000;

const HOSTS: Readonly<Record<string, Catalogue>> = {
  "hrcak.srce.hr": "hrcak",
  "croris.hr": "crosbi",
  "www.croris.hr": "crosbi",
  "bib.irb.hr": "crosbi",
  "www.bib.irb.hr": "crosbi",
};

export function readEntry(input: string): Entry {
  const identifier = parseIdentifier(input);
  if (identifier) return { kind: "identifier", identifier };
  const text = input.trim().replace(/\s+/g, " ");
  if (text === "" || text.length > REFERENCE_MAX) return { kind: "invalid" };
  if (!text.includes(" ")) {
    const host = /^(?:https?:\/\/)?([^/?#]+)/i.exec(text)?.[1]?.toLowerCase() ?? "";
    const catalogue = Object.hasOwn(HOSTS, host) ? HOSTS[host] : undefined;
    return catalogue ? { kind: "catalogue-link", catalogue } : { kind: "invalid" };
  }
  return { kind: "reference", text };
}
