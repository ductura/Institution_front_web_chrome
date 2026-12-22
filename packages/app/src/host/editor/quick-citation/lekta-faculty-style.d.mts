// Types of ./lekta-faculty-style.mjs: only the parts this module reads. Keep in step with the Lekta pin.
export interface CitationInput {
  type: "knjiga" | "poglavlje" | "clanak" | "mrezni" | "zavrsni" | "propis";
  authors?: string; title?: string; container?: string; editor?: string; year?: string; publisher?: string;
  place?: string; volume?: string; issue?: string; pages?: string; url?: string; doi?: string; accessed?: string; institution?: string;
}
export interface CitationResult { citation: string; inText: string; missing: string[] }
export interface FacultyCitationStyle {
  readonly token: string;
  readonly label: string;
  readonly source: string;
  format(input: CitationInput): CitationResult;
}
export function stylesOfProfile(profileId: string): Promise<FacultyCitationStyle[]>;
export function parseReference(raw: string): { type: CitationInput["type"]; fields: Partial<CitationInput>; lowConfidence: boolean };
