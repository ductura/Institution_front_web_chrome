// WEB-LEKTA-JEZGRA: the model the pure checks read. It is built from the editor's document (`from-editor.ts`), never
// from OOXML, so nothing here knows about Word. Every check is informative (D-222) and none blocks a submission.

export type CoreBlockKind = "heading" | "paragraph" | "list" | "quote" | "table" | "figure";

export type CoreBlock = {
  /** Position among the document's top-level blocks. Stable for one read; used to point at the block. */
  readonly index: number;
  readonly kind: CoreBlockKind;
  readonly text: string;
  /** Heading level, 1 and up. Only on `heading`. */
  readonly level?: number;
};

/** A citation atom: the source it points at, in the block that holds it. */
export type CoreCitation = { readonly block: number; readonly sourceId: string };
/** One source of the work's list ("Literatura"), with the label the interface shows. */
export type CoreSource = { readonly id: string; readonly label: string };

/** A footnote of the work, numbered from 1 in the order the editor holds them. */
export type CoreFootnote = { readonly id: number; readonly text: string };

/** `citations`, `sources` and `footnotes` are absent when the reader did not collect them; they then read as none. */
export type CoreDoc = {
  readonly blocks: readonly CoreBlock[];
  readonly citations?: readonly CoreCitation[];
  readonly sources?: readonly CoreSource[];
  readonly footnotes?: readonly CoreFootnote[];
};

/** What the faculty asks for. `null` or empty means "not asked", never "fine". */
export type CoreRules = {
  readonly wordMin: number | null;
  readonly wordMax: number | null;
  readonly requiredSections: readonly string[];
  /** Deepest heading level the faculty allows; Lekta's default is 3. */
  readonly maxHeadingLevel?: number;
};

export type CoreArea = "headings" | "sections" | "scope" | "contents" | "elements" | "consistency" | "references" | "legal";
export type CoreStatus = "ok" | "deviation" | "info" | "none";

/** One finding. `id` names the case, `values` fill the sentence in the interface, `block` points at the text. */
export type CoreFinding = {
  readonly area: CoreArea;
  readonly id: string;
  readonly status: CoreStatus;
  readonly values: Readonly<Record<string, string | number>>;
  readonly block?: number;
};

export type CoreReport = {
  readonly findings: readonly CoreFinding[];
  readonly deviations: number;
};
