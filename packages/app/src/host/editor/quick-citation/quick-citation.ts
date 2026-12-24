// LM-D7-WEB (DAN-1640): a citation in the faculty's style from one entry. The DOI/ISBN lookup is the existing quick
// source (`sources.lookup.post`, only the identifier is sent); the styles and the formatting are Lekta's. A faculty
// without a verified style gets none: no other style is put in its place. Not mounted yet.
import type { SourceDraft } from "@ductura/ui";

import { lookupSource, type LookupOutcome, type SourceLookup } from "@/components/editor/sources/quick-source/lookup";

import { readEntry, type Catalogue } from "./entry";
import { parseReference, stylesOfProfile, type CitationInput, type CitationResult, type FacultyCitationStyle } from "./lekta-faculty-style.mjs";
import { citationInputOf, restore } from "./to-lekta";

/** The assignment's faculty as its format rules name it (`facultyRules` of student.assignment-format-rules-third.get). */
export type Faculty = { readonly profileId: string; readonly citationStyle: string | null };

export type StyleChoice = { readonly token: string; readonly label: string };

export type Formatted =
  | (CitationResult & { readonly kind: "cited"; readonly style: StyleChoice & { readonly source: string } })
  /** The faculty has several verified styles and its rules name none of them: the student picks. */
  | { readonly kind: "choose"; readonly choices: readonly StyleChoice[] }
  | { readonly kind: "no-faculty-style" };

export type QuickCitation =
  | { readonly state: "found"; readonly draft: SourceDraft; readonly formatted: Formatted }
  /** A pasted reference; `uncertain` when the parser read little of it. */
  | { readonly state: "parsed"; readonly fields: CitationInput; readonly uncertain: boolean; readonly formatted: Formatted }
  | { readonly state: "catalogue-link"; readonly catalogue: Catalogue }
  | { readonly state: Exclude<LookupOutcome["state"], "found" | "results"> };

export type Options = {
  readonly lookup: SourceLookup;
  readonly faculty: Faculty | null;
  /** The token the student picked after `choose`. */
  readonly picked?: string;
  readonly styles?: (profileId: string) => Promise<FacultyCitationStyle[]>;
};

/** The one style to use: the picked one, else the one the rules name, else the only one when the rules name none. */
export async function formatForProfile(input: CitationInput, { faculty, picked, styles = stylesOfProfile }: Omit<Options, "lookup">): Promise<Formatted> {
  if (!faculty) return { kind: "no-faculty-style" };
  const all = await styles(faculty.profileId);
  const wanted = picked ?? faculty.citationStyle;
  const style = wanted !== null ? all.find((s) => s.token === wanted) : all.length === 1 ? all[0] : undefined;
  if (!style) {
    // Rules that name a style with no verified spec are not answered with a different one.
    return wanted === null && all.length > 1
      ? { kind: "choose", choices: all.map(({ token, label }) => ({ token, label })) }
      : { kind: "no-faculty-style" };
  }
  const result = style.format(input);
  // In Lekta's input `pages` is both the source's extent and the quoted page. From one entry only the extent is
  // known, so the in-text form is made without it.
  const { inText } = style.format({ ...input, pages: "" });
  return {
    kind: "cited", citation: restore(result.citation), inText: restore(inText), missing: result.missing,
    style: { token: style.token, label: style.label, source: style.source },
  };
}

export async function quickCitation(input: string, options: Options): Promise<QuickCitation> {
  const entry = readEntry(input);
  if (entry.kind === "invalid") return { state: "invalid" };
  if (entry.kind === "catalogue-link") return { state: "catalogue-link", catalogue: entry.catalogue };
  if (entry.kind === "reference") {
    const { type, fields, lowConfidence } = parseReference(entry.text);
    if (!fields.title || !(fields.authors || fields.year)) return { state: "invalid" };
    const read: CitationInput = { ...fields, type };
    return { state: "parsed", fields: read, uncertain: lowConfidence, formatted: await formatForProfile(read, options) };
  }
  const outcome = await lookupSource(input, options.lookup);
  // Without a title search there is never a list of results.
  if (outcome.state === "results") return { state: "failed" };
  if (outcome.state !== "found") return { state: outcome.state };
  const doi = entry.identifier.kind === "doi" ? entry.identifier.value : undefined;
  return { state: "found", draft: outcome.draft, formatted: await formatForProfile(citationInputOf(outcome.draft, doi), options) };
}
