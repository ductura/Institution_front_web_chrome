export type SourceType = 'knjiga' | 'poglavlje' | 'clanak' | 'mrezni' | 'zavrsni' | 'propis';

export type CitationStyle =
  | 'autor-godina' | 'apa' | 'apa6' | 'harvard' | 'chicago-author-date' | 'fusnota' | 'ieee' | 'vancouver';

export type CitationInput = { type: SourceType } & Partial<
  Record<
    | 'authors' | 'title' | 'container' | 'editor' | 'year' | 'publisher' | 'place' | 'volume' | 'issue' | 'pages'
    | 'url' | 'doi' | 'accessed' | 'published' | 'institution' | 'workKind',
    string
  >
>;

export interface CitationResult {
  citation: string;
  inText: string;
  missing: string[];
  notes: string[];
  sortAs?: string;
}

/** The part of Lekta's record that its renderer reads. */
export interface CitationSpec {
  authorFormat: object;
  inText: { mode: 'author-year' | 'author-page' | 'note-number' | 'bracket-number' | 'paren-number' };
  numbering?: { referenceMarker: string } | null;
  bibliography: { sort: 'alphabetical' | 'appearance' };
  sourceTypes: ReadonlyArray<{ type: SourceType; template: string; requiredFields?: string[] }>;
}

export function formatFromSpec(spec: CitationSpec, input: CitationInput): CitationResult;
export function formatCitation(input: CitationInput, style: CitationStyle): CitationResult;
