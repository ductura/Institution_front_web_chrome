/**
 * Canonical document model (F1 step F1-2a).
 *
 * Plain TypeScript: no React, no Supabase, no editor library. The canonical
 * document is the academic source of truth; editor state is only a projection
 * of it, never the other way around.
 *
 * F1 node model (dossier §5): text blocks of one level (paragraph, heading 1-3
 * and, from E1, the bullet list item and the quote paragraph) and a single
 * inline type (text with bold/italic marks). Blocks never nest: a list is
 * consecutive list items, a block quote consecutive quote paragraphs. Ids are opaque UUIDs and
 * are part of the canonical identity of a node, not a rendering detail.
 */

import type { DocumentColor, ParagraphLayoutValue } from "./layout-v5";
import type { DocumentSection, ParagraphDefinition } from "./section-v5";
import { isWhiteSpaceCodePoint } from "./forbidden";

/** Schema version stamped on every canonical document produced in F1. */
export const DOCUMENT_SCHEMA_VERSION = 1;

/**
 * Document v2: the citation node and the list of sources
 * (docs/contracts/document-schema-v2.md, DAN-619). Accepted by
 * `validateVersionedDocument` only; `validateDocument` and every caller that
 * expects a v1 document still refuse it. A work keeps the version of its
 * revision zero, and a v1 document never changes version on load,
 * normalisation or sync: `schemaVersion` is in the hashed bytes.
 */
export const DOCUMENT_SCHEMA_VERSION_V2 = 2;

/**
 * Document v3: footnote, cross reference and the citation attributes `via`
 * and `rq` (docs/contracts/document-schema-v3.md). Like v2 it is accepted by
 * `validateVersionedDocument` only, and no work changes version.
 */
export const DOCUMENT_SCHEMA_VERSION_V3 = 3;

declare const nodeIdBrand: unique symbol;

/**
 * Opaque node identity. Branded so a raw `string` cannot be passed where a
 * validated node id is expected; at runtime it is just the UUID text.
 */
export type NodeId = string & { readonly [nodeIdBrand]: "NodeId" };

/**
 * RFC 4122 shape: 8-4-4-4-12 hex, version nibble 1-8, variant nibble 8/9/a/b.
 * Case-insensitive on input; ids we mint are lowercase. The nil UUID and
 * other version-0 strings are deliberately rejected: they are never a real
 * identity and would silently collide across documents.
 */
const NODE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Structural check only: says nothing about whether the id exists anywhere. */
export function isNodeId(value: unknown): value is NodeId {
  return typeof value === "string" && NODE_ID_PATTERN.test(value);
}

/**
 * Mints a new node id. `uuidFn` is injectable so tests and future replay
 * tooling stay deterministic; the default is the platform CSPRNG.
 *
 * Throws if the generator returns something that is not a UUID, because a
 * malformed id would poison the document and every later CAS round-trip.
 */
export function newNodeId(uuidFn: () => string = defaultUuid): NodeId {
  const candidate = uuidFn();
  if (!isNodeId(candidate)) {
    throw new Error(`newNodeId: generator returned a non-UUID value`);
  }
  return candidate;
}

function defaultUuid(): string {
  return crypto.randomUUID();
}

/** Inline formatting available in F1. */
export type Mark = "bold" | "italic";

/** Canonical mark order: bold before italic. Stored arrays are sorted by it. */
export const MARK_ORDER: readonly Mark[] = ["bold", "italic"];

const MARK_RANK: Record<Mark, number> = { bold: 0, italic: 1 };

export function isMark(value: unknown): value is Mark {
  return value === "bold" || value === "italic";
}

/** Sort comparator for the canonical mark order. */
export function compareMarks(a: Mark, b: Mark): number {
  return MARK_RANK[a] - MARK_RANK[b];
}

/** True when `marks` is deduplicated and in canonical order. */
export function marksAreCanonical(marks: readonly Mark[]): boolean {
  for (let i = 1; i < marks.length; i += 1) {
    if (compareMarks(marks[i - 1]!, marks[i]!) >= 0) {
      return false;
    }
  }
  return true;
}

/** Deduplicates and sorts marks into canonical order. Pure. */
export function canonicalMarks(marks: readonly Mark[]): Mark[] {
  return [...new Set(marks)].sort(compareMarks);
}

/** Set equality on two canonical mark arrays. */
export function marksEqual(a: readonly Mark[], b: readonly Mark[]): boolean {
  const left = canonicalMarks(a);
  const right = canonicalMarks(b);
  return left.length === right.length && left.every((mark, i) => mark === right[i]);
}

/** The only inline node in F1. `text` is always non-empty in a valid document. */
export type InlineNode = {
  type: "text";
  text: string;
  marks: Mark[];
};

export type ParagraphNode = {
  type: "paragraph";
  id: NodeId;
  children: InlineNode[];
};

export type HeadingLevel = 1 | 2 | 3;

export type HeadingNode = {
  type: "heading";
  id: NodeId;
  level: HeadingLevel;
  children: InlineNode[];
};

/**
 * One item of a bullet list (E1, #823). A flat text block like a paragraph:
 * consecutive items are shown as one list, and there is no nesting.
 */
export type BulletItemNode = {
  type: "bulletItem";
  id: NodeId;
  children: InlineNode[];
};

/**
 * One paragraph of a block quote (E1, #823). A flat text block like a
 * paragraph: consecutive quote paragraphs are shown as one block quote.
 */
export type QuoteNode = {
  type: "quote";
  id: NodeId;
  children: InlineNode[];
};

export type DocumentNode = ParagraphNode | HeadingNode | BulletItemNode | QuoteNode;

/** Block types whose only fields are `type`, `id` and `children`. */
export const PLAIN_BLOCK_TYPES = ["paragraph", "bulletItem", "quote"] as const;

export type PlainBlockType = (typeof PLAIN_BLOCK_TYPES)[number];

export function isPlainBlockType(value: unknown): value is PlainBlockType {
  return (PLAIN_BLOCK_TYPES as readonly unknown[]).includes(value);
}

/**
 * The block types each accepted document version takes, and the only list of
 * accepted versions. A version is accepted only with its own entry here; a
 * new node joins the version that brings it, never v1.
 */
export const DOCUMENT_BLOCK_TYPES_BY_VERSION: ReadonlyMap<number, ReadonlySet<string>> = new Map([
  [DOCUMENT_SCHEMA_VERSION, new Set<string>(["heading", ...PLAIN_BLOCK_TYPES])],
  [DOCUMENT_SCHEMA_VERSION_V2, new Set<string>(["heading", ...PLAIN_BLOCK_TYPES])],
  [DOCUMENT_SCHEMA_VERSION_V3, new Set<string>(["heading", ...PLAIN_BLOCK_TYPES])],
]);

export type DocumentSchemaVersion =
  | typeof DOCUMENT_SCHEMA_VERSION
  | typeof DOCUMENT_SCHEMA_VERSION_V2
  | typeof DOCUMENT_SCHEMA_VERSION_V3;

export function isAcceptedDocumentSchemaVersion(value: unknown): value is DocumentSchemaVersion {
  return typeof value === "number" && DOCUMENT_BLOCK_TYPES_BY_VERSION.has(value);
}

/**
 * A whole document. Always at least one block node: an "empty document" is one
 * paragraph with no children, never an empty `nodes` array.
 */
export type CanonicalDocument = {
  schemaVersion: typeof DOCUMENT_SCHEMA_VERSION;
  nodes: DocumentNode[];
};

export function isHeadingLevel(value: unknown): value is HeadingLevel {
  return value === 1 || value === 2 || value === 3;
}

/** Builder for a text node; marks are canonicalised for the caller. */
export function textNode(text: string, marks: readonly Mark[] = []): InlineNode {
  return { type: "text", text, marks: canonicalMarks(marks) };
}

export function paragraphNode(id: NodeId, children: readonly InlineNode[] = []): ParagraphNode {
  return { type: "paragraph", id, children: [...children] };
}

export function headingNode(
  id: NodeId,
  level: HeadingLevel,
  children: readonly InlineNode[] = [],
): HeadingNode {
  return { type: "heading", id, level, children: [...children] };
}

export function bulletItemNode(id: NodeId, children: readonly InlineNode[] = []): BulletItemNode {
  return { type: "bulletItem", id, children: [...children] };
}

export function quoteNode(id: NodeId, children: readonly InlineNode[] = []): QuoteNode {
  return { type: "quote", id, children: [...children] };
}

// ---------------------------------------------------------------------------
// Document v2 (docs/contracts/document-schema-v2.md §1 to §3)

declare const sourceIdBrand: unique symbol;

/** Id of a source record: a canonical lowercase UUID v4 (contract §2.1). */
export type SourceId = string & { readonly [sourceIdBrand]: "SourceId" };

/** The pattern of `STEP_NODE_ID` (edit-step.ts): lowercase v4, nil refused. */
const SOURCE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isSourceId(value: unknown): value is SourceId {
  return typeof value === "string" && SOURCE_ID_PATTERN.test(value);
}

/** Most sources one document holds (contract §1). */
export const MAX_DOCUMENT_SOURCES = 500;
/** Longest citation locator, in code points (contract §3.1). */
export const MAX_CITATION_LOCATOR_CODE_POINTS = 100;
export const MAX_SOURCE_AUTHORS = 50;
export const MAX_SOURCE_EDITORS = 20;
export const MAX_SOURCE_URL_LENGTH = 2048;

/** Longest value of each text field of a source, in code points (§2.3). */
export const SOURCE_TEXT_FIELD_MAX = {
  title: 1000,
  bookTitle: 1000,
  journal: 500,
  name: 300,
  publisher: 300,
  family: 200,
  given: 200,
  place: 200,
  acronym: 50,
  volume: 50,
  issue: 50,
  pages: 50,
} as const;

/**
 * Inline atom pointing at a source (D-134, D-226). No marks, no text: it takes
 * one position. `locator`, when present, is 1 to 100 code points.
 */
export type CitationNode = {
  type: "citation";
  sourceId: SourceId;
  locator?: string;
};

export type InlineNodeV2 = InlineNode | CitationNode;

export type ParagraphNodeV2 = { type: "paragraph"; id: NodeId; children: InlineNodeV2[] };
export type BulletItemNodeV2 = { type: "bulletItem"; id: NodeId; children: InlineNodeV2[] };
export type QuoteNodeV2 = { type: "quote"; id: NodeId; children: InlineNodeV2[] };

/** A heading takes no citation (contract §3.1), so it is the v1 heading. */
export type DocumentNodeV2 = ParagraphNodeV2 | HeadingNode | BulletItemNodeV2 | QuoteNodeV2;

export type SourcePerson = { kind: "person"; family: string; given: string };
export type SourceOrganization = { kind: "organization"; name: string; acronym?: string };
export type SourceAuthor = SourcePerson | SourceOrganization;

type DocumentSourceBase = {
  id: SourceId;
  authors: SourceAuthor[];
  year: number;
  title: string;
};

/**
 * A source record as the document stores it (contract §2). The fields of
 * `Source` in `src/domain/citation/types.ts` without `yearSuffix`, which the
 * formatter derives from the whole list, plus the `id` citations point at.
 */
export type DocumentSource =
  | (DocumentSourceBase & { type: "book"; place: string; publisher: string })
  | (DocumentSourceBase & {
      type: "article";
      journal: string;
      volume?: string;
      issue?: string;
      pages?: string;
    })
  | (DocumentSourceBase & {
      type: "chapter";
      editors: SourcePerson[];
      bookTitle: string;
      place: string;
      publisher: string;
      pages?: string;
    })
  | (DocumentSourceBase & { type: "web"; url: string; accessed: string });

export const SOURCE_TYPES = ["book", "article", "chapter", "web"] as const;

export type SourceType = (typeof SOURCE_TYPES)[number];

/** The types only a source of v5 can have (v5 §2.12.1, ED-FAK-04-SRV). */
export const ADDED_SOURCE_TYPES = [
  "thesis",
  "legislation",
  "caseLaw",
  "archival",
  "standard",
  "patent",
  "dataset",
  "software",
  "interview",
  "artwork",
  "audiovisual",
] as const;
export const SOURCE_TYPES_V5 = [...SOURCE_TYPES, ...ADDED_SOURCE_TYPES] as const;

export type SourceTypeV5 = (typeof SOURCE_TYPES_V5)[number];

/** What a thesis was written for (v5 §2.12.1). */
export const THESIS_KINDS = ["undergraduate", "graduate", "specialist", "doctoral"] as const;
export type ThesisKind = (typeof THESIS_KINDS)[number];

/** The same for a source of v5, with its new text fields (v5 §2.12). */
export const SOURCE_TEXT_FIELD_MAX_V5 = {
  ...SOURCE_TEXT_FIELD_MAX,
  edition: 100,
  series: 300,
  institution: 300,
  gazette: 300,
  gazetteIssue: 100,
  court: 300,
  caseNumber: 100,
  archive: 300,
  collection: 300,
  signature: 100,
  standardNumber: 100,
  patentNumber: 100,
  office: 300,
  repository: 300,
  version: 100,
  medium: 200,
  holder: 300,
  duration: 100,
} as const;
/** Longest DOI of a source, in characters (v5 §2.12). */
export const MAX_SOURCE_DOI_LENGTH = 300;

/**
 * A source record of document v5 (v5 §2.12, ED-POB-26-SRV): only `id`, `type`
 * and `title` must be there. A field its type asks for may be absent, and the
 * source is then incomplete (`missingSourceFields`); nothing is stored about
 * that. Every `DocumentSource` is one, with the same bytes.
 */
export type DocumentSourceV5 = {
  id: SourceId;
  type: SourceTypeV5;
  title: string;
  authors?: SourceAuthor[];
  year?: number;
  /** Of a book and a chapter; the place of a thesis, the publisher of four added types too. */
  place?: string;
  publisher?: string;
  /** Of an article. */
  journal?: string;
  volume?: string;
  issue?: string;
  /** Of a chapter. */
  editors?: SourcePerson[];
  bookTitle?: string;
  /** Of a web page and every added type. */
  url?: string;
  /** The kept copy of what `url` shows, in a web archive; of the types with a `url`. */
  archiveUrl?: string;
  /** Of a thesis. */
  institution?: string;
  thesisKind?: ThesisKind;
  /** Of legislation. */
  gazette?: string;
  gazetteIssue?: string;
  celex?: string;
  eli?: string;
  /** Of case law: only the mark of the case, never the names of its parties. */
  court?: string;
  caseNumber?: string;
  decisionDate?: string;
  ecli?: string;
  /** Of archival material. */
  archive?: string;
  collection?: string;
  signature?: string;
  /** Of a standard and a patent. */
  standardNumber?: string;
  patentNumber?: string;
  office?: string;
  /** Of a dataset and software. */
  repository?: string;
  version?: string;
  /** Of an interview. */
  interviewer?: SourcePerson[];
  interviewDate?: string;
  /** Of an artwork and audiovisual material. */
  medium?: string;
  holder?: string;
  duration?: string;
  /** Of every type. */
  pages?: string;
  accessed?: string;
  doi?: string;
  isbn?: string;
  edition?: string;
  translator?: SourcePerson[];
  series?: string;
};

export type CanonicalDocumentV2 = {
  schemaVersion: typeof DOCUMENT_SCHEMA_VERSION_V2;
  nodes: DocumentNodeV2[];
  sources: DocumentSource[];
};

/** A document of any accepted version. */
export type VersionedDocument = CanonicalDocument | CanonicalDocumentV2 | CanonicalDocumentV3;

export function citationNode(sourceId: SourceId, locator?: string): CitationNode {
  return locator === undefined
    ? { type: "citation", sourceId }
    : { type: "citation", sourceId, locator };
}

// ---------------------------------------------------------------------------
// Document v3 (docs/contracts/document-schema-v3.md §1 to §3)

/** Longest `via` of a citation, in code points (contract v3 §3.2). */
export const MAX_CITATION_VIA_CODE_POINTS = 200;
/** Longest text of a footnote, in code points (contract v3 §3.3). */
export const MAX_FOOTNOTE_TEXT_CODE_POINTS = 2000;

declare const requestIdBrand: unique symbol;

/** Id of a "Mentor traži potvrdu" request kept outside the document (§3.2). */
export type RequestId = string & { readonly [requestIdBrand]: "RequestId" };

/** `rq` has the form of `sourceId`: a lowercase UUID v4, nil refused. */
export function isRequestId(value: unknown): value is RequestId {
  return typeof value === "string" && SOURCE_ID_PATTERN.test(value);
}

/**
 * `targetId` of a cross reference (§3.4): a block id in the form an edit step
 * writes it (lowercase UUID v4), narrower than `isNodeId` on purpose.
 */
export function isCrossReferenceTarget(value: unknown): value is NodeId {
  return typeof value === "string" && SOURCE_ID_PATTERN.test(value);
}

/** The v2 citation with the optional `via` (§3.2) and `rq`. */
export type CitationNodeV3 = CitationNode & { via?: string; rq?: RequestId };

/** What a locator counts, in v5 (v5 §2.13): str., pogl., čl., st., t. */
export const CITATION_LOCATOR_KINDS = ["page", "chapter", "article", "paragraph", "point"] as const;
export type CitationLocatorKind = (typeof CITATION_LOCATOR_KINDS)[number];
/** What a source is cited for, as the student says it (v5 §2.13, R-190). It is never printed. */
export const CITATION_PURPOSES = ["method", "data", "support", "dispute", "background"] as const;
export type CitationPurpose = (typeof CITATION_PURPOSES)[number];
/** Longest `prefix` and `suffix` of a cited source, in code points (v5 §2.13). */
export const MAX_CITATION_AFFIX_CODE_POINTS = 200;
/** Most sources beside the first in one citation (v5 §2.13). */
export const MAX_CITATION_ALSO = 19;

/**
 * One source of a v5 citation (v5 §2.13) and how it is shown. The fields of
 * the first one stand on the citation itself, so a v4 citation is unchanged.
 */
export type CitedSourceV5 = {
  sourceId: SourceId;
  locator?: string;
  locatorKind?: CitationLocatorKind;
  prefix?: string;
  /** Absent means the student did not say. */
  purpose?: CitationPurpose;
  suffix?: string;
  /** The text already names the author; absent means the citation does. */
  suppressAuthor?: true;
  via?: string;
};
export type CitationNodeV5 = CitationNodeV3 & CitedSourceV5 & { also?: CitedSourceV5[] };

/** The optional fields v5 adds to a citation; those of an item of `also` are all but `also`. */
export const CITATION_ADDED_FIELDS_V5 = [
  "also",
  "locatorKind",
  "prefix",
  "purpose",
  "suffix",
  "suppressAuthor",
] as const;

/** Every source a citation names, in its order. A citation up to v4 names one. */
export function citedSourcesOf(citation: CitationNodeV5): readonly CitedSourceV5[] {
  return [citation, ...(citation.also ?? [])];
}

/**
 * Plain text, no marks, one position (§3.3). Its number is derived. `id` is a
 * v5 field (ED-POB-39): a cross reference may point at a note that has one.
 */
export type FootnoteNode = { type: "footnote"; text: string; id?: NodeId };

/**
 * Points at a block by id (§3.4). A target that is no block, or no heading,
 * is valid and shown as a cross reference without a target.
 */
export type CrossReferenceNode = { type: "crossReference"; targetId: NodeId; form?: CrossReferenceForm };

/** How a reference reads, a v5 field (ED-POB-40); absent is the full name. */
export const CROSS_REFERENCE_FORMS = ["short", "number", "page"] as const;
export type CrossReferenceForm = (typeof CROSS_REFERENCE_FORMS)[number];
export const isCrossReferenceForm = (value: unknown): value is CrossReferenceForm =>
  (CROSS_REFERENCE_FORMS as readonly unknown[]).includes(value);

export type InlineNodeV3 = InlineNode | CitationNodeV3 | FootnoteNode | CrossReferenceNode;

export type ParagraphNodeV3 = { type: "paragraph"; id: NodeId; children: InlineNodeV3[] };
export type BulletItemNodeV3 = { type: "bulletItem"; id: NodeId; children: InlineNodeV3[] };
export type QuoteNodeV3 = { type: "quote"; id: NodeId; children: InlineNodeV3[] };

/** A heading takes no atom (§3.1), so it is the v1 heading. */
export type DocumentNodeV3 = ParagraphNodeV3 | HeadingNode | BulletItemNodeV3 | QuoteNodeV3;

export type CanonicalDocumentV3 = {
  schemaVersion: typeof DOCUMENT_SCHEMA_VERSION_V3;
  nodes: DocumentNodeV3[];
  sources: DocumentSource[];
};

export function footnoteNode(text: string): FootnoteNode {
  return { type: "footnote", text };
}

export function crossReferenceNode(targetId: NodeId): CrossReferenceNode {
  return { type: "crossReference", targetId };
}

// ---------------------------------------------------------------------------
// Document v4 (docs/contracts/document-schema-v4.md §1 to §4). Read by
// `validateDocumentV4` only until the consumers take v4 (contract §11); it
// is not yet in `DOCUMENT_BLOCK_TYPES_BY_VERSION` or `VersionedDocument`.

export const DOCUMENT_SCHEMA_VERSION_V4 = 4;

/** Longest `tex` of a block formula and of an inline formula (§4.1). */
export const MAX_FORMULA_TEX_CODE_POINTS = 4000;
export const MAX_INLINE_FORMULA_TEX_CODE_POINTS = 1000;
/** Longest `caption` of a code block (§4.2). */
export const MAX_CODE_CAPTION_CODE_POINTS = 300;
/** Longest `href` of a link mark (§3). */
export const MAX_LINK_HREF_LENGTH = 2048;

/**
 * Closed list of code block languages (§4.2), alphabetical, the same as the server's. `cpp`, `matlab`, `verilog`
 * and `vhdl` are additive (SHEMA-V4-FORMULA-KOD): a document written before them never carries them.
 */
export const CODE_LANGUAGES = [
  "assembly", "bash", "c", "cpp", "csharp", "go", "html", "java", "javascript", "julia", "kotlin", "matlab", "php", "python", "r", "rust", "sql",
  "swift", "typescript", "verilog", "vhdl",
] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];

export const BOX_KINDS = [
  "definition",
  "theorem",
  "lemma",
  "corollary",
  "example",
  "remark",
  "proof",
] as const;
export type BoxKind = (typeof BOX_KINDS)[number];

export type HighlightMark = { color: string; type: "highlight" };
export type LangMark = { lang: string; type: "lang" };
export type LinkMark = { href: string; type: "link" };
export type PasteMark = { pasteId: string; sourceId?: SourceId; type: "paste" };
/** Space added between letters, in twentieths of a point (v5 §3); negative draws them together, never 0. */
export type LetterSpacingMark = { twips: number; type: "letterSpacing" };
export const MIN_LETTER_SPACING = -40;
export const MAX_LETTER_SPACING = 200;

/**
 * A mark without attributes is a string, one with attributes an object (§3).
 * `strike`, `smallCaps` and `letterSpacing` are marks of document v5 only: `validateDocumentV4` refuses them.
 */
export type MarkV4 =
  | Mark
  | "underline"
  | "strike"
  | "smallCaps"
  | "sup"
  | "sub"
  | "imported"
  | TextColorMark
  | UnderlineStyleMark
  | HighlightMark
  | LangMark
  | LinkMark
  | PasteMark
  | IndexTermMark
  | LetterSpacingMark;

/** The named colors of document v5 (§2.18): the text shade and the light fill of each, as the server has them. */
export const DOCUMENT_COLOR_HEX = {
  yellow: { text: "#655c0b", fill: "#fcf6c5" },
  orange: { text: "#854e0f", fill: "#fce2c5" },
  red: { text: "#b31e14", fill: "#fcc9c5" },
  pink: { text: "#ae1354", fill: "#fcc5dc" },
  purple: { text: "#9215bc", fill: "#eec5fc" },
  blue: { text: "#1849dc", fill: "#c5d3fc" },
  lightBlue: { text: "#0e607c", fill: "#c5eefc" },
  teal: { text: "#0b6559", fill: "#c5fcf5" },
  green: { text: "#0c6a23", fill: "#c5fcd3" },
  lime: { text: "#35650b", fill: "#dffcc5" },
  brown: { text: "#7e4f30", fill: "#fcdbc5" },
  gold: { text: "#6e540c", fill: "#fcedc5" },
  grey: { text: "#595959", fill: "#ebebeb" },
} as const satisfies Record<DocumentColor, { text: string; fill: string }>;
export const isDocumentColor = (value: unknown): value is DocumentColor =>
  typeof value === "string" && Object.hasOwn(DOCUMENT_COLOR_HEX, value);
/** v5 only: the color of the text, by name. */
export type TextColorMark = { type: "textColor"; color: DocumentColor };

/**
 * The text shade on screen, mixed with the ink of the surface it stands on, so
 * it stays readable on a light and on a dark sheet.
 */
export const textColorCss = (color: DocumentColor) =>
  `color-mix(in srgb, ${DOCUMENT_COLOR_HEX[color].text} 60%, currentColor)`;

/** v5 only: a line under the text other than the plain one, which stays `underline` (§3). */
export const UNDERLINE_STYLES = ["single", "double", "dotted", "dashed", "wavy"] as const;
export type UnderlineStyle = (typeof UNDERLINE_STYLES)[number];
export type UnderlineStyleMark = { type: "underlineStyle"; style: UnderlineStyle; color?: DocumentColor };
export const isUnderlineStyle = (value: unknown): value is UnderlineStyle => (UNDERLINE_STYLES as readonly unknown[]).includes(value);
/** `single` is `solid` in CSS; without a color the line takes that of the text. */
export const underlineCss = (style: UnderlineStyle, color?: DocumentColor | null) => ({
  textDecorationLine: "underline",
  textDecorationStyle: style === "single" ? "solid" : style,
  ...(color ? { textDecorationColor: textColorCss(color) } : {}),
} as const);

/** v5 only: an entry of the index of terms and names; without `term` it is the marked text itself. */
export type IndexTermMark = { type: "indexTerm"; term?: string; sub?: string; see?: string; seeAlso?: string };
export const MAX_INDEX_TERM_CODE_POINTS = 200;

/** Canonical order of mark types (§3); each type appears at most once. */
export const MARK_V4_ORDER = [
  "bold",
  "italic",
  "underline",
  "sup",
  "sub",
  "highlight",
  "lang",
  "link",
  "paste",
  "imported",
] as const;
/** Canonical order of mark types of document v5: v4 with `strike`, `smallCaps`, `textColor`, `letterSpacing` and `indexTerm` (§3). */
export const MARK_V5_ORDER = [
  "bold",
  "italic",
  "underline",
  "underlineStyle",
  "strike",
  "smallCaps",
  "sup",
  "sub",
  "textColor",
  "letterSpacing",
  "highlight",
  "lang",
  "link",
  "indexTerm",
  "paste",
  "imported",
] as const;
export type MarkV4Type = (typeof MARK_V5_ORDER)[number];

/** Most named styles of one document v5 and the longest name (contract v5 §2.24). */
export const MAX_PARAGRAPH_STYLES = 50;
export const MAX_PARAGRAPH_STYLE_NAME_CODE_POINTS = 60;
/** The marks a named style can give its paragraph (the server's list). */
export const PARAGRAPH_STYLE_MARKS = ["bold", "italic", "underline", "smallCaps", "textColor", "letterSpacing"] as const;
export type ParagraphStyleId = string;
export type ParagraphStyle = {
  id: ParagraphStyleId;
  name: string;
  align?: ParagraphAlign;
  indent?: number;
  layout?: ParagraphLayoutValue;
  marks?: MarkV4[];
};

export function markV4Type(mark: MarkV4): MarkV4Type {
  return typeof mark === "string" ? mark : mark.type;
}

export type TextNodeV4 = { type: "text"; text: string; marks: MarkV4[] };
export type InlineFormulaNode = { type: "inlineFormula"; tex: string };

/**
 * Formatted footnote content (contract v4 §3.3): a flat run of text with
 * `bold`, `italic`, `sup`, `sub` and `link`, and citations. `text` stays required and is its
 * plain form (`footnotePlainText`). The web reads, shows and returns it; no
 * command of the editor writes it.
 */
export const FOOTNOTE_CONTENT_MARKS = ["bold", "italic", "sup", "sub", "link"] as const;
/** Most nodes of one footnote's `content`. */
export const MAX_FOOTNOTE_CONTENT_NODES = 200;
export type FootnoteContentNode = TextNodeV4 | CitationNodeV3;
export type FootnoteNodeV4 = FootnoteNode & { content?: FootnoteContentNode[] };

/** The text of footnote content in order, a citation adding nothing, without white space at either end. */
export function footnotePlainText(content: readonly FootnoteContentNode[]): string {
  const joined = content.map((node) => (node.type === "text" ? node.text : "")).join("");
  // White space by the closed list of the text rules (v2 §2.3), never by \s.
  let start = 0;
  let end = joined.length;
  while (start < end && isWhiteSpaceCodePoint(joined.charCodeAt(start))) start += 1;
  while (end > start && isWhiteSpaceCodePoint(joined.charCodeAt(end - 1))) end -= 1;
  return joined.slice(start, end);
}

/**
 * v5 only (ED-POB-132): a place in the text that shows a value the work already
 * has. Only its kind is stored, never the value, so a reader works it out
 * (`fields.ts`). It holds no words of the author, and a heading may hold one.
 */
export const FIELD_KINDS = ["date", "chapter", "pageCount", "wordCount"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];
export type FieldNode = { type: "field"; field: FieldKind };
export const isFieldKind = (value: unknown): value is FieldKind => (FIELD_KINDS as readonly unknown[]).includes(value);

/** v5 §2.23: a new line inside the same block; no attributes, no marks. */
export type HardBreakNode = { type: "hardBreak" };

/** A reader of the words of a block sees a v5 line break as a newline (§2.23); every other child stays as it is. */
export const breakAsText = <T extends object>(child: T): T | { type: "text"; text: "\n"; marks: never[] } =>
  (child as { type?: string }).type === "hardBreak" ? { type: "text", text: "\n", marks: [] } : child;
/** `hardBreak` is of v5 only: `validateDocumentV4` refuses it. */
export type InlineNodeV4 =
  TextNodeV4 | CitationNodeV3 | FootnoteNodeV4 | CrossReferenceNode | InlineFormulaNode | FieldNode | HardBreakNode;

/**
 * Document v5 (ED-OGL-POPISI, docs/plan/ogl/4-umetni.md) is v4 with a few
 * optional fields, so it shares the v4 node types; `validateDocumentV4`
 * refuses each of them and `validateDocumentV5` takes them. The editor never
 * writes a field at its default (it leaves the field out), but a default that
 * is written is valid and stays, with a hash of its own, as on the server:
 *   - `level` of a list item: 0 to MAX_LIST_LEVEL (absent is the top level 0);
 *   - `align` of a paragraph: left, center, right or justify (absent is left);
 *   - `indent` of a paragraph: 0 to MAX_PARAGRAPH_INDENT steps (absent is 0);
 *   - `alt` of an image: a tidy text; `wrap`: only `true`, on a picture at a
 *     side of an upright page; `chartSource`: the table it was drawn from;
 *   - `columnWidths` of a table: one share per column (absent is equal widths);
 *   - the look of a table (`TableLook`): its width, place, row heights and column alignment;
 *   - the `strike` mark.
 */
export const DOCUMENT_SCHEMA_VERSION_V5 = 5;
export const LIST_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
export type ListLevel = (typeof LIST_LEVELS)[number];
/** Deepest list level: nine levels, 0 to 8. */
export const MAX_LIST_LEVEL = 8;
export const PARAGRAPH_ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export type ParagraphAlign = (typeof PARAGRAPH_ALIGNMENTS)[number];
export const MAX_PARAGRAPH_INDENT = 5;
export const MAX_IMAGE_ALT_CODE_POINTS = 500;
export const MAX_IMAGE_LICENSE_CODE_POINTS = 100;
export const MAX_IMAGE_ANNOTATIONS = 40;
export const MAX_IMAGE_ANNOTATION_TEXT_CODE_POINTS = 120;
export const MAX_IMAGE_DIMENSION_TEXT_CODE_POINTS = 60;
export const MAX_IMAGE_SCALE_WIDTH = 1_000_000_000;
/** Column widths (contract v5 §2.5): an equal column is 100, the widths add up to 100 for each column. */
export const COLUMN_WIDTH_UNIT = 100;
export const MIN_COLUMN_WIDTH = 10;
/** On what right a picture is used, as the student says it (contract v5 §2.7.1). */
export const IMAGE_USAGE_RIGHTS = ["own", "licence", "permission", "publicDomain"] as const;
export type ImageUsageRight = (typeof IMAGE_USAGE_RIGHTS)[number];
export const CHART_KINDS = ["bar", "line", "scatter", "pie"] as const;
export type ChartKind = (typeof CHART_KINDS)[number];
/**
 * The table a chart was drawn from (contract v5 §2.7): its block id and the
 * SHA-256 of the JCS of its `{header, rows}` at that moment. The table may be
 * gone or changed since; that is what the field is there to show.
 */
export type ChartSource = {
  kind: ChartKind;
  tableId: NodeId;
  tableSha256: string;
  /** Table columns holding the errors, in series order; not on a pie chart. */
  errorColumns?: number[];
  /** A regression line; scatter only. */
  regression?: ChartRegression;
};
export const CHART_REGRESSIONS = ["linear"] as const;
export type ChartRegression = (typeof CHART_REGRESSIONS)[number];

export type ParagraphNodeV4 = {
  type: "paragraph";
  id: NodeId;
  children: InlineNodeV4[];
  variantGroup?: string;
  /** v5 only. */
  align?: ParagraphAlign;
  /** v5 only. */
  indent?: number;
  /** v5 only (§2.18). */
  layout?: ParagraphLayoutValue;
  /** v5 only (§2.21): a term of a glossary or its description. */
  definition?: ParagraphDefinition;
  /** v5 only (§2.24): the id of a named style; one that the list lacks gives nothing. Never beside `definition`. */
  style?: ParagraphStyleId;
};
export type HeadingNodeV4 = {
  type: "heading";
  id: NodeId;
  level: HeadingLevel;
  /** A field only in v5. */
  children: (TextNodeV4 | FieldNode)[];
  /** v5 only, on level 1: the chapter is an appendix. */
  appendix?: true;
  /** v5 only (§2.36), on level 1: the chapter and its subheadings have no number; never an appendix. */
  unnumbered?: true;
  /** v5 only (§2.18). */
  layout?: ParagraphLayoutValue;
  /** v5 only (§2.22): the section of the work that starts at this heading. */
  section?: DocumentSection;
};
export const ORDERED_LIST_STYLES = [
  "decimalDot",
  "decimalParen",
  "lowerLetterParen",
  "upperLetterDot",
  "lowerRomanDot",
  "upperRomanDot",
  "lowerRomanParens",
  "decimalMultilevel",
] as const;
export type OrderedListStyle = (typeof ORDERED_LIST_STYLES)[number];
export const BULLET_LIST_STYLES = ["disc", "circle", "square", "dash"] as const;
export const LIST_STYLES = { orderedItem: ORDERED_LIST_STYLES, bulletItem: BULLET_LIST_STYLES } as const;
export const MAX_LIST_START = 32_767;

export type BulletItemNodeV4 = {
  type: "bulletItem";
  id: NodeId;
  children: InlineNodeV4[];
  /** v5 only. */
  level?: ListLevel;
  listStyle?: (typeof BULLET_LIST_STYLES)[number];
  /** v5 only (§2.19 and §2.20): the item's own sign, and its checkbox (`false` is an empty one). */
  marker?: string;
  checked?: boolean;
  /** v5 only (§2.18). */
  layout?: ParagraphLayoutValue;
};
export type QuoteNodeV4 = { type: "quote"; id: NodeId; children: InlineNodeV4[]; /** v5 only (§2.18). */ layout?: ParagraphLayoutValue };
/**
 * An item of a numbered list (contract v4 §2.2, SRV#754): a flat text block
 * like the bullet item, with no field but `type`, `id` and `children`; no
 * nesting. The number is never stored: it is the item's position in a run of
 * consecutive items (`orderedListNumbers`), so the editor and the export
 * always agree.
 */
export type OrderedItemNodeV4 = {
  type: "orderedItem";
  id: NodeId;
  children: InlineNodeV4[];
  /** v5 only. */
  level?: ListLevel;
  listStyle?: OrderedListStyle;
  start?: number;
  /** v5 only (§2.18). */
  layout?: ParagraphLayoutValue;
};
/** Text only, every text node with `marks: []` (§4.2). */
export type CodeBlockNode = {
  type: "codeBlock";
  id: NodeId;
  children: TextNodeV4[];
  language?: CodeLanguage;
  caption?: string;
};
/** v5 §2.26: what a code block says about itself besides its text. All optional. */
export const CODE_ROLES = ["output", "before", "after"] as const;
export type CodeRole = (typeof CODE_ROLES)[number];
export const MAX_CODE_HIGHLIGHT_RANGES = 50;
export const MAX_CODE_FILE_NAME_CODE_POINTS = 255;
export const MAX_CODE_ORIGIN_LINE = 1_000_000;
/** Lines of the block, from 1, both included. */
export type CodeLineRange = { from: number; to: number };
/** The lines of the student's file the block was taken from. */
export type CodeOrigin = { fileName?: string; fromLine: number; toLine: number };
export type CodeBlockNodeV5 = CodeBlockNode & {
  highlightLines?: CodeLineRange[];
  origin?: CodeOrigin;
  role?: CodeRole;
};
/** The only nesting of v4: one or more paragraphs (§4.3). */
export type BoxNode = { type: "box"; id: NodeId; kind: BoxKind; children: ParagraphNodeV4[] };
export type FormulaNode = { type: "formula"; id: NodeId; tex: string };
export type PageBreakNode = { type: "pageBreak"; id: NodeId };
/** v5 only (§2.36): a line from margin to margin between two blocks, at the top level alone. */
export type HorizontalRuleNode = { type: "horizontalRule"; id: NodeId };
/** v5 only (ED-POB-159): the notations a score is written in. */
export const MUSIC_NOTATIONS = ["abc", "musicxml"] as const;
export type MusicNotation = (typeof MUSIC_NOTATIONS)[number];
export const MAX_MUSIC_SOURCE_CODE_POINTS = 20000;
export const MAX_MUSIC_CAPTION_CODE_POINTS = 500;
/** v5 only: a score, stored as its source. Neither the source nor the caption counts as words of the work. */
export type MusicNode = { type: "music"; id: NodeId; notation: MusicNotation; source: string; caption?: string };

export type DocumentNodeV4 =
  | ParagraphNodeV4
  | HeadingNodeV4
  | BulletItemNodeV4
  | OrderedItemNodeV4
  | QuoteNodeV4
  | CodeBlockNode
  | BoxNode
  | FormulaNode
  | PageBreakNode
  | MusicNode
  | HorizontalRuleNode
  | TableNode
  | ImageNode;

/** Document v4, the image (contract v4 §5.2) and the cover (§7). */
export type ImageCrop = { bottom: number; left: number; right: number; top: number };
export type ImageNode = {
  type: "image";
  id: NodeId;
  widthPercent: number;
  align: "left" | "center" | "right";
  landscape: boolean;
  attachmentId?: string;
  attachmentSha256?: string;
  crop?: ImageCrop;
  title?: string;
  source?: string;
  /** v5 only. */
  alt?: string;
  /** v5 only: the text runs beside the picture, on the side `align` leaves free. */
  wrap?: true;
  /** v5 only. */
  chartSource?: ChartSource;
  /** v5 only. */
  usageRight?: ImageUsageRight;
  /** srv#2287: the licence of a picture, as the student wrote it. */
  license?: string;
  /** v5 only: pictures with the same group id stand side by side as one figure (contract v5 §2.7.2). */
  group?: ImageGroup;
  /** v5 only, on a picture with a file: the real width of the whole uncropped picture (contract v5 §2.28). */
  scale?: ImageScale;
  /** v5 only, on a picture with a file: marks drawn over it, in the order drawn (contract v5 §2.29). */
  annotations?: ImageAnnotation[];
};
export const IMAGE_SCALE_UNITS = ["nm", "um", "mm", "cm", "m", "km"] as const;
/** `width` is in thousandths of `unit`. */
export type ImageScale = { width: number; unit: (typeof IMAGE_SCALE_UNITS)[number] };
/** Ten-thousandths of the whole uncropped picture from its top left. */
export type ImagePoint = { x: number; y: number };
export type ImageBox = ImagePoint & { width: number; height: number };
export type ImageAnnotation = { color: DocumentColor } & (
  | { kind: "arrow"; from: ImagePoint; to: ImagePoint }
  | { kind: "number"; at: ImagePoint; value: number }
  | { kind: "text"; at: ImagePoint; text: string }
  | { kind: "dimension"; from: ImagePoint; to: ImagePoint; text: string }
  | { kind: "scaleBar"; at: ImagePoint; length: number }
  | { kind: "detail"; source: ImageBox; target: ImageBox }
);
export const IMAGE_GROUP_COLUMNS = [2, 3] as const;
export type ImageGroup = { id: string; columns: (typeof IMAGE_GROUP_COLUMNS)[number]; title?: string };
export type CoverV4 = { study?: string; place?: string; date?: string };

export type CanonicalDocumentV4 = {
  schemaVersion: typeof DOCUMENT_SCHEMA_VERSION_V4;
  nodes: DocumentNodeV4[];
  sources: DocumentSource[];
  cover?: CoverV4;
};

/** Document v5: the nodes of v4 with the fields marked "v5 only". */
export const MAX_FORMULA_MACROS = 100;
export const MAX_FORMULA_MACRO_NAME_LETTERS = 32;
export const MAX_FORMULA_MACRO_ARGS = 9;
export const MAX_FORMULA_MACRO_BODY_CODE_POINTS = 500;
/** The commands no macro may call or be named after (server v5 §2.27), without the leading backslash. */
export const REFUSED_MACRO_COMMANDS = [
  ...["def", "edef", "gdef", "xdef", "let", "futurelet", "global", "long", "outer"],
  ...["newcommand", "renewcommand", "providecommand", "newenvironment", "renewenvironment"],
  ...["DeclareMathOperator", "DeclareRobustCommand", "DeclarePairedDelimiter"],
  ...["csname", "endcsname", "expandafter", "noexpand", "makeatletter", "makeatother"],
  ...["catcode", "char", "verb", "special", "directlua", "require", "usepackage"],
  ...["input", "include", "immediate", "openin", "openout", "read", "write"],
  ...["href", "url", "includegraphics", "htmlClass", "htmlData", "htmlId", "htmlStyle"],
] as const;

/** A shorthand command of the formulas of the whole work: `name` with its backslash. */
export type FormulaMacro = { args: number; body: string; name: string };

/** The literature list split by the type of the source (ED-POB-108); the student's choice, off without the field. */
export type BibliographyGroups = "sourceType";

export type CanonicalDocumentV5 = Omit<CanonicalDocumentV4, "schemaVersion" | "sources"> & {
  /** Absent on a work without macros; never empty. */
  formulaMacros?: FormulaMacro[];
  bibliographyGroups?: BibliographyGroups;
  sources: DocumentSourceV5[];
  schemaVersion: typeof DOCUMENT_SCHEMA_VERSION_V5;
  /** The student's own named styles (§2.24); those of the faculty come from its profile. */
  paragraphStyles?: ParagraphStyle[];
};

/** A document of the v4 family: every reader of v4 reads v5 too. */
export type CanonicalDocumentV4Plus = CanonicalDocumentV4 | CanonicalDocumentV5;

/** The versions of the v4 family, for capability checks (`>= 4`). */
export type SchemaVersionV4Plus = typeof DOCUMENT_SCHEMA_VERSION_V4 | typeof DOCUMENT_SCHEMA_VERSION_V5;

// Document v4, the table (contract v4 §5.1).

/** Most cells of one table, longest cell and longest figure title or source. */
export const MAX_TABLE_CELLS = 3000;
export const MAX_TABLE_CELL_CODE_POINTS = 1000;
export const MAX_FIGURE_TEXT_CODE_POINTS = 500;

export type TableCellFill = { color: string; column: number; row: number };
export type TableMerge = { column: number; columnSpan: number; row: number; rowSpan: number };

/** The look of a v5 table (contract v5 §2.8 to §2.11): narrower than the text, where it then stands, rows and columns. */
export const MIN_TABLE_WIDTH_PERCENT = 20;
/** The narrowest column of a table with `widthPercent`, in percent of the text width. */
export const MIN_TABLE_COLUMN_PERCENT = 5;
export const TABLE_ALIGNS = ["center", "right"] as const;
export const MAX_ROW_HEIGHT_PT = 400;
export const COLUMN_ALIGNS = ["left", "center", "right"] as const;
export const TABLE_LOOK_FIELDS = ["align", "columnAligns", "rowHeights", "widthPercent"] as const;
export const CELL_VERTICAL_ALIGNS = ["top", "center", "bottom"] as const;
export const TABLE_VERTICAL_ALIGNS = ["center", "bottom"] as const;
export const TABLE_CELL_ALIGN_FIELDS = ["cellAligns", "verticalAlign"] as const;
/** Cells whose text is the value of a formula (§2.25). */
export const TABLE_FORMULA_FIELDS = ["cellFormulas"] as const;
/** `formula` begins with `=`; the text of the cell is what the client computed from it. */
export type TableCellFormula = { row: number; column: number; formula: string };
/** Citations at the end of the text of a cell (§2.38). */
export const TABLE_CITATION_FIELDS = ["cellCitations"] as const;
/** The citation itself has the fields of an inline one (§2.13), but for `type` and `rq`. */
export type TableCellCitation = { row: number; column: number } & CitedSourceV5 & { also?: CitedSourceV5[] };
/** Which borders are drawn (§2.23); every line of every row and column is the absence. */
export const TABLE_LINE_STYLES = ["noVertical", "none", "outer", "three"] as const;
export const MAX_TABLE_NOTE_CODE_POINTS = 1000;
/** The lines and the note under a table (§2.23, §2.24). The editor keeps them and does not set them yet. */
export const TABLE_NOTE_FIELDS = ["lineStyle", "note"] as const;
/** At least one of `horizontal` and `vertical`; the absent one follows the column or the table. */
export type TableCellAlign = {
  row: number;
  column: number;
  horizontal?: (typeof COLUMN_ALIGNS)[number];
  vertical?: (typeof CELL_VERTICAL_ALIGNS)[number];
};
export type TableLook = {
  lineStyle?: (typeof TABLE_LINE_STYLES)[number];
  note?: string;
  verticalAlign?: (typeof TABLE_VERTICAL_ALIGNS)[number];
  cellAligns?: TableCellAlign[];
  cellFormulas?: TableCellFormula[];
  cellCitations?: TableCellCitation[];
  widthPercent?: number;
  align?: (typeof TABLE_ALIGNS)[number];
  rowHeights?: number[];
  columnAligns?: (typeof COLUMN_ALIGNS)[number][];
};

export type CellCitationNode = CitationNodeV5 & { row: number; column: number };
const asInline = new WeakMap<readonly TableCellCitation[], readonly CellCitationNode[]>();

/** The citations of a table's cells as inline ones, in the order of the cells; none in v4. One table gives the same nodes each time. */
export function cellCitationsOf(table: object): readonly CellCitationNode[] {
  const { cellCitations } = table as { cellCitations?: readonly TableCellCitation[] | null };
  if (!Array.isArray(cellCitations)) return [];
  const own = cellCitations as readonly TableCellCitation[];
  let nodes = asInline.get(own);
  if (nodes === undefined) asInline.set(own, nodes = own.map((cell) => ({ type: "citation", ...cell })));
  return nodes;
}

export const isCellCitation = (node: object): node is CellCitationNode => "row" in node && (node as { type?: unknown }).type === "citation";
/** The citation at the end of one cell. */
export const cellCitationAt = (table: object, row: number, column: number): CellCitationNode | undefined =>
  cellCitationsOf(table).find((own) => own.row === row && own.column === column);

export type TableNode = TableLook & {
  type: "table";
  id: NodeId;
  rows: string[][];
  header: boolean;
  stripes: boolean;
  landscape: boolean;
  headerFill?: string;
  cellFills?: TableCellFill[];
  merges?: TableMerge[];
  title?: string;
  source?: string;
  /** v5 only: one share per column. */
  columnWidths?: number[];
};
