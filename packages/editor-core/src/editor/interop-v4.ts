/**
 * Canonical document v4 ↔ Tiptap JSON (docs/contracts/document-schema-v4.md,
 * §2 to §7 and the last paragraph of §9). Every block and atom is a node of
 * the name of its `type`; its attributes are the fields of the document
 * without `type`, `id` and `children`, an absent optional field being `null`,
 * plus the block's `nodeId`. A mark with attributes is `{type, attrs}` with
 * the same attribute names; one without is `{type}`.
 *
 * As in v3, nothing that is an atom (inline or block) is repaired: a mark on
 * an inline atom, an unknown key or attribute is reported, and
 * `validateDocumentV4` stays the last gate for every value. The one thing
 * read leniently is an empty optional field (`""`, `[]`), which the client
 * never stores (contract "Za klijenta"): it counts as absent.
 *
 * Like `interop.ts`, this module does not import Tiptap.
 */

import { validateFormulaMacros } from "../document/document/validate-macros-v5";
import { INDEX_TERM_ATTRS, keptNames } from "./kept-fields";
import {
  canonicalMarksV4,
  CITATION_ADDED_FIELDS_V5,
  type CitationNodeV5,
  DOCUMENT_SCHEMA_VERSION_V4,
  DOCUMENT_SCHEMA_VERSION_V5,
  isHeadingLevel,
  isNodeId,
  MARK_V4_ORDER,
  MARK_V5_ORDER,
  markV4Type,
  newNodeId,
  normalizeDocumentV4,
  validateDocumentV4,
  validateDocumentV5,
  type CanonicalDocumentV4,
  type CanonicalDocumentV4Plus,
  type CanonicalDocumentV5,
  type CoverV4,
  type ParagraphStyle,
  type BibliographyGroups,
  type FormulaMacro,
  type DocumentNodeV4,
  type InlineNodeV4,
  type MarkV4,
  type NodeId,
  type ParagraphNodeV4,
  type TextNodeV4,
  type ValidationError,
} from "../document/document";
import { LAYOUT_BLOCKS, type ParagraphLayoutValue } from "../document/document/layout-v5";
import { LIST_AND_SECTION_FIELDS } from "../document/document/section-v5";
import { validateParagraphStyles } from "../document/document/validate-paragraph-styles-v5";
import { validateSources } from "../document/document/validate-sources";
import { readable } from "../document/document/validate-table-look";
import { TABLE_NOTE_FIELDS } from "../document/document/schema";
import { TABLE_ADDED_FIELDS_V5 } from "../document/document/validate-table-v4";
import { TABLE_FORMULA_FIELDS } from "../document/document/schema";
import { isPlainObject } from "../document/json";
import {
  defaultIdFactory,
  NODE_ID_ATTRIBUTE,
  type IdFactory,
  type InteropError,
  type TiptapMarkJSON,
  type TiptapNodeJSON,
} from "./interop";

export type TiptapDocumentJSONV4 = {
  type: "doc";
  attrs: { sources: CanonicalDocumentV4Plus["sources"]; cover: CoverV4 | null; paragraphStyles?: ParagraphStyle[] | null; formulaMacros?: FormulaMacro[] | null; bibliographyGroups?: BibliographyGroups | null };
  content: TiptapNodeJSON[];
};

export type CanonicalCandidateV4 =
  | { ok: true; doc: CanonicalDocumentV4 }
  | { ok: false; errors: InteropError[] };
export type CanonicalCandidateV5 =
  | { ok: true; doc: CanonicalDocumentV5 }
  | { ok: false; errors: InteropError[] };

type Version = 4 | 5;

export type BlockAtomType = "table" | "image" | "formula" | "pageBreak" | "music" | "horizontalRule";
/** The atom blocks v4 does not have; v5 alone reads, draws and pastes them. */
export const isV5Atom = (type: BlockAtomType): type is "music" | "horizontalRule" => type === "music" || type === "horizontalRule";
export type BlockAtomNode = Extract<DocumentNodeV4, { type: BlockAtomType }>;

/** The fields of each atom block of v4, in the order of the editor's attributes. */
export const BLOCK_ATOM_FIELDS: Readonly<Record<Exclude<BlockAtomType, "music" | "horizontalRule">, readonly string[]>> = {
  table: ["rows", "header", "stripes", "landscape", "headerFill", "cellFills", "merges", "title", "source"],
  image: ["attachmentId", "attachmentSha256", "crop", "widthPercent", "align", "landscape", "title", "source"],
  formula: ["tex"],
  pageBreak: [],
};
/** v5: the score, and the added fields of the table and the image (ED-POB-159, schema.ts, ED-OGL-POPISI, ED-POB-64). */
export const BLOCK_ATOM_FIELDS_V5: Readonly<Record<BlockAtomType, readonly string[]>> = {
  ...BLOCK_ATOM_FIELDS,
  table: [...BLOCK_ATOM_FIELDS.table, ...TABLE_ADDED_FIELDS_V5, ...TABLE_NOTE_FIELDS, ...TABLE_FORMULA_FIELDS],
  image: [...BLOCK_ATOM_FIELDS.image, "alt", "wrap", "chartSource", "usageRight", "group", "license", "scale", "annotations"],
  music: ["notation", "source", "caption"],
  horizontalRule: [],
};
/** The fields of `type` in `version`; a type the version does not have holds none. */
const atomFields = (type: BlockAtomType, version: Version): readonly string[] =>
  version === 5 ? BLOCK_ATOM_FIELDS_V5[type] : isV5Atom(type) ? [] : BLOCK_ATOM_FIELDS[type];

const OPTIONAL_FIELDS = new Set([
  "headerFill", "cellFills", "merges", "title", "source", "attachmentId", "attachmentSha256", "crop", "alt",
  "wrap", "chartSource", "usageRight", "group", "license", "scale", "annotations", "caption", ...TABLE_ADDED_FIELDS_V5, ...TABLE_NOTE_FIELDS, ...TABLE_FORMULA_FIELDS,
]);
const TEXT_BLOCKS = new Set(["paragraph", "heading", "bulletItem", "orderedItem", "quote", "codeBlock"]);
export const isBlockAtomType = (type: string): type is BlockAtomType => Object.hasOwn(BLOCK_ATOM_FIELDS_V5, type);

/** Attributes of each inline atom (contract v3 §3, v4 §4.1). */
const INLINE_ATOM_ATTRS: Readonly<Record<string, readonly string[]>> = {
  citation: ["sourceId", "locator", "via", "rq"],
  footnote: ["text", "content"],
  crossReference: ["targetId"],
  inlineFormula: ["tex"],
  field: ["field"],
};
/** Attributes of each mark with attributes (contract §3). */
const MARK_ATTRS: Readonly<Record<string, readonly string[]>> = {
  textColor: ["color"],
  underlineStyle: ["style", "color"],
  highlight: ["color"],
  lang: ["lang"],
  link: ["href"],
  paste: ["pasteId", "sourceId"],
  letterSpacing: ["twips"],
  indexTerm: INDEX_TERM_ATTRS,
};
const LEAF_KEYS = new Set(["type", "attrs", "marks"]);

/** Absent, `null`, `""` and `[]` all mean "no value" for an optional field. */
const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

/** JSON data only: what `structuredClone` and the validator can read without throwing. */
function isJsonData(value: unknown, depth = 0): boolean {
  if (depth > 64) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.every((item) => isJsonData(item, depth + 1));
  return isPlainObject(value) && Object.values(value).every((item) => isJsonData(item, depth + 1));
}

const isUnmarked = (marks: unknown) => marks === undefined || (Array.isArray(marks) && marks.length === 0);

/* ------------------------------------------------------- canonical → tiptap */

export function markToTiptapV4(mark: MarkV4): TiptapMarkJSON {
  if (typeof mark === "string") return { type: mark };
  if (mark.type === "paste") return { type: "paste", attrs: { pasteId: mark.pasteId, sourceId: mark.sourceId ?? null } };
  const { type, ...attrs } = mark;
  return { type, attrs: { ...attrs } };
}

function inlineToTiptapV4(child: InlineNodeV4, version: Version): TiptapNodeJSON {
  switch (child.type) {
    case "text":
      return child.marks.length === 0
        ? { type: "text", text: child.text }
        : { type: "text", text: child.text, marks: canonicalMarksV4(child.marks).map(markToTiptapV4) };
    case "citation":
      return {
        type: "citation",
        attrs: { sourceId: child.sourceId, locator: child.locator ?? null, via: child.via ?? null, rq: child.rq ?? null,
          ...(version === 5 && Object.fromEntries(CITATION_ADDED_FIELDS_V5.map(key =>
            [key, structuredClone((child as CitationNodeV5)[key] ?? null)]))),
        },
      };
    case "footnote":
      return { type: "footnote", attrs: { text: child.text, content: child.content ? structuredClone(child.content) : null, ...(version === 5 && { id: child.id ?? null }) } };
    case "crossReference":
      return { type: "crossReference", attrs: { targetId: child.targetId, ...(version === 5 && { form: child.form ?? null }) } };
    case "inlineFormula":
      return { type: "inlineFormula", attrs: { tex: child.tex } };
    case "field":
      return { type: "field", attrs: { field: child.field } };
    case "hardBreak":
      return { type: "hardBreak" };
  }
}

/** The editor attributes of an atom block, without `nodeId`; absent optional fields are `null`. */
export function blockAtomToAttrs(node: BlockAtomNode, version: Version = 4): Record<string, unknown> {
  const fields = node as unknown as Record<string, unknown>;
  return Object.fromEntries(atomFields(node.type, version).map((key) => [key, structuredClone(fields[key] ?? null)]));
}

/**
 * The attributes after a change of an atom's other fields: a v5 field the
 * change leaves impossible goes with it, in the same step, or the document
 * would be refused (contract v5 §2.5 to §2.11). Widths, heights and alignments
 * fit only their number of columns or rows; text runs beside a picture only at
 * a side of an upright page.
 */
export function fittingAttrs(attrs: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(attrs.rows)) return fittingTable(attrs, attrs.rows as readonly (readonly string[])[]);
  // Nor does text run beside a picture of a group.
  return attrs.wrap === true && (attrs.align === "center" || attrs.landscape === true || attrs.group != null) ? { ...attrs, wrap: null } : attrs;
}

function fittingTable(attrs: Record<string, unknown>, rows: readonly (readonly string[])[]): Record<string, unknown> {
  const columns = rows[0]?.length ?? 0;
  const misfit = (field: string, length: number, absent?: unknown) => {
    const list = attrs[field];
    return Array.isArray(list) && (list.length !== length || (absent !== undefined && list.every((own) => own === absent)));
  };
  const next: Record<string, unknown> = {
    ...attrs,
    ...(misfit("columnWidths", columns) ? { columnWidths: null } : {}),
    ...(misfit("rowHeights", rows.length, 0) ? { rowHeights: null } : {}),
    ...(misfit("columnAligns", columns, "left") ? { columnAligns: null } : {}),
    ...(misfit("columnFormats", columns, "") ? { columnFormats: null } : {}),
    ...(attrs.slantedHeaders === true && attrs.header !== true ? { slantedHeaders: null } : {}),
  };
  if (typeof next.widthPercent !== "number") return next;
  // More columns need a wider table; one as wide as the text has no width of its own and no other place.
  const widths = Array.isArray(next.columnWidths) ? (next.columnWidths as number[]) : undefined;
  let width = next.widthPercent;
  while (width < 100 && !readable(width, columns, widths)) width += 1;
  return width < 100 ? { ...next, widthPercent: width } : { ...next, widthPercent: null, align: null };
}

/**
 * The editor attributes v5 adds, each `null` when the field is absent:
 * `level` of a list item, `align` and `indent` of a paragraph. A default that
 * is written (0, left) stays written, as on the server, or the document would
 * get another hash (contract v5 §2.2). v4 has none of them.
 */
function v5Attrs(node: DocumentNodeV4): Record<string, unknown> {
  const layout = (LAYOUT_BLOCKS as readonly string[]).includes(node.type) ? { layout: (node as { layout?: unknown }).layout ?? null } : {};
  // §2.19 to §2.22: every editor node holds these, `null` while absent.
  const added = Object.fromEntries((LIST_AND_SECTION_FIELDS.find(([type]) => type === node.type)?.[1] ?? [])
    .map((field) => [field, (node as Record<string, unknown>)[field] ?? null]));
  if (node.type === "bulletItem" || node.type === "orderedItem") return {
    ...layout,
    ...added,
    level: node.level ?? null, listStyle: node.listStyle ?? null,
    ...(node.type === "orderedItem" ? { start: node.start ?? null } : {}),
  };
  if (node.type === "paragraph") return { ...layout, ...added, align: node.align ?? null, indent: node.indent ?? null, style: node.style ?? null };
  if (node.type === "heading" || node.type === "codeBlock") {
    const fields = node as unknown as Record<string, unknown>;
    return { ...layout, ...added, ...Object.fromEntries(keptNames(node.type).map((key) => [key, structuredClone(fields[key] ?? null)])) };
  }
  return { ...layout, ...added };
}

function nodeToTiptapV4(node: DocumentNodeV4, version: Version): TiptapNodeJSON {
  const id = { [NODE_ID_ATTRIBUTE]: node.id };
  if (isBlockAtomType(node.type)) return { type: node.type, attrs: { ...id, ...blockAtomToAttrs(node as BlockAtomNode, version) } };
  if (node.type === "box") {
    return { type: "box", attrs: { ...id, kind: node.kind }, content: node.children.map((child) => nodeToTiptapV4(child, version)) };
  }
  const own: Record<string, unknown> =
    node.type === "heading"
      ? { ...id, level: node.level }
      : node.type === "paragraph"
        ? { ...id, variantGroup: node.variantGroup ?? null }
        : node.type === "codeBlock"
          ? { ...id, language: node.language ?? null, caption: node.caption ?? null }
          : id;
  const attrs = version === 5 ? { ...own, ...v5Attrs(node) } : own;
  const children: readonly InlineNodeV4[] = (node as { children: InlineNodeV4[] }).children;
  // As in v1: an empty textblock has no `content`, like Tiptap's `getJSON()`.
  return children.length === 0 ? { type: node.type, attrs } : { type: node.type, attrs, content: children.map(child => inlineToTiptapV4(child, version)) };
}

/**
 * Projects a v4 or v5 document onto Tiptap JSON of its own editor (the v5
 * editor has the attributes of `v5Attrs` and the image `alt`). Total: cannot fail.
 */
export function canonicalToTiptapV4(doc: CanonicalDocumentV4Plus): TiptapDocumentJSONV4 {
  const version: Version = doc.schemaVersion === DOCUMENT_SCHEMA_VERSION_V5 ? 5 : 4;
  return {
    type: "doc",
    attrs: {
      sources: structuredClone(doc.sources),
      cover: doc.cover === undefined ? null : structuredClone(doc.cover),
      // v5 only (§2.24): the v4 editor has no such attribute.
      ...(doc.schemaVersion === DOCUMENT_SCHEMA_VERSION_V5
        ? { paragraphStyles: structuredClone(doc.paragraphStyles ?? null), formulaMacros: structuredClone((doc as CanonicalDocumentV5).formulaMacros ?? null), bibliographyGroups: (doc as CanonicalDocumentV5).bibliographyGroups ?? null }
        : {}),
    },
    content: doc.nodes.map((node) => nodeToTiptapV4(node, version)),
  };
}

/** The same projection, named for v5 readers. */
export const canonicalToTiptapV5: (doc: CanonicalDocumentV5) => TiptapDocumentJSONV4 = canonicalToTiptapV4;

/* ------------------------------------------------------- tiptap → canonical */

/**
 * The canonical fields of an atom block from its editor attributes: an
 * optional field without a value is left out, everything else is copied as
 * it is for the validator to judge. Unknown attributes are the caller's.
 */
export function blockAtomFromAttrs(
  type: BlockAtomType,
  attrs: Record<string, unknown>,
  version: Version = 4,
): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const key of atomFields(type, version)) {
    const value = attrs[key];
    const absent = key === "cellAligns" || key === "verticalAlign" ? value == null : isEmpty(value);
    if (OPTIONAL_FIELDS.has(key) ? absent : value === undefined) continue;
    fields[key] = structuredClone(value);
  }
  return fields;
}

type Ctx = { seen: Set<string>; idFor: IdFactory; count: number; errors: InteropError[]; version: Version };

/** The attributes of a node or mark, or null with an error when they are not JSON data. */
function attrsOf(raw: Record<string, unknown>, path: string, errors: InteropError[]): Record<string, unknown> | null {
  if (raw.attrs === undefined) return {};
  if (!isPlainObject(raw.attrs) || !isJsonData(raw.attrs)) {
    errors.push({ path: `${path}.attrs`, code: "TIPTAP_ATTRS_NOT_OBJECT" });
    return null;
  }
  return raw.attrs;
}

/**
 * As in v1 (`interop.ts`): a missing id, or one already seen in the
 * document (a box's paragraphs included), is minted anew; a malformed one is
 * reported, never repaired. `idFor` gets the block's number in document order.
 */
function resolveId(attrs: Record<string, unknown>, path: string, ctx: Ctx): NodeId | null {
  const index = ctx.count++;
  const raw = attrs[NODE_ID_ATTRIBUTE];
  if (raw !== undefined && raw !== null) {
    if (!isNodeId(raw)) {
      ctx.errors.push({ path: `${path}.attrs.${NODE_ID_ATTRIBUTE}`, code: "TIPTAP_NODE_ID_INVALID" });
      return null;
    }
    if (!ctx.seen.has(raw.toLowerCase())) {
      ctx.seen.add(raw.toLowerCase());
      return raw;
    }
  }
  let id = ctx.idFor(index);
  while (ctx.seen.has(id.toLowerCase())) id = newNodeId();
  ctx.seen.add(id.toLowerCase());
  return id;
}

function projectMarksV4(raw: unknown, path: string, errors: InteropError[], version: Version): MarkV4[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push({ path: `${path}.marks`, code: "TIPTAP_MARKS_NOT_ARRAY" });
    return null;
  }
  const marks: MarkV4[] = [];
  const before = errors.length;
  raw.forEach((rawMark: unknown, index) => {
    const markPath = `${path}.marks[${index}]`;
    if (!isPlainObject(rawMark)) {
      errors.push({ path: markPath, code: "TIPTAP_MARK_NOT_OBJECT" });
      return;
    }
    const type = rawMark.type;
    const known: readonly string[] = version === 5 ? MARK_V5_ORDER : MARK_V4_ORDER;
    if (typeof type !== "string" || !known.includes(type)) {
      errors.push({ path: `${markPath}.type`, code: "TIPTAP_UNKNOWN_MARK" });
      return;
    }
    const attrs = attrsOf(rawMark, markPath, errors);
    if (!attrs) return;
    const allowed = MARK_ATTRS[type] ?? [];
    if (Object.keys(attrs).some((key) => !allowed.includes(key))) {
      errors.push({ path: `${markPath}.attrs`, code: "UNKNOWN_FIELD" });
      return;
    }
    // Two marks of one type would lose one in `canonicalMarksV4`.
    if (marks.some((seen) => markV4Type(seen) === type)) {
      errors.push({ path: markPath, code: "MARKS_DUPLICATE" });
      return;
    }
    if (allowed.length === 0) {
      marks.push(type as MarkV4);
      return;
    }
    const mark: Record<string, unknown> = { type };
    // A required attribute is copied even when null, so the validator names it.
    // The line's color is optional too: `null` from the editor is no color.
    const optional = (key: string) => key === "sourceId" || type === "indexTerm" || (type === "underlineStyle" && key === "color");
    for (const key of allowed) if (!optional(key) || !isEmpty(attrs[key])) mark[key] = attrs[key];
    marks.push(mark as MarkV4);
  });
  return errors.length > before ? null : canonicalMarksV4(marks);
}

function projectInlineV4(raw: unknown, path: string, errors: InteropError[], version: Version): InlineNodeV4 | null {
  if (!isPlainObject(raw)) {
    errors.push({ path, code: "TIPTAP_NODE_NOT_OBJECT" });
    return null;
  }
  const type = raw.type;
  if (type === "text") {
    if (typeof raw.text !== "string") {
      errors.push({ path: `${path}.text`, code: "TIPTAP_INLINE_TEXT_NOT_STRING" });
      return null;
    }
    const marks = projectMarksV4(raw.marks, path, errors, version);
    return marks === null ? null : { type: "text", text: raw.text, marks };
  }
  // A mark the editor left on a line break (bold over two lines) is not part of the document (v5 §2.23).
  if (type === "hardBreak" && version === 5 && Object.keys(raw).every((key) => LEAF_KEYS.has(key))) return { type };
  if (typeof type !== "string" || !Object.hasOwn(INLINE_ATOM_ATTRS, type) || (type === "field" && version !== 5)) {
    errors.push({ path: `${path}.type`, code: "TIPTAP_UNKNOWN_NODE_TYPE" });
    return null;
  }
  if (Object.keys(raw).some((key) => !LEAF_KEYS.has(key))) {
    errors.push({ path, code: "TIPTAP_CITATION_INVALID" });
    return null;
  }
  if (!isUnmarked(raw.marks)) {
    errors.push({ path: `${path}.marks`, code: "TIPTAP_CITATION_MARKED" });
    return null;
  }
  const attrs = attrsOf(raw, path, errors);
  if (!attrs) return null;
  const added = version !== 5 ? [] : type === "citation" ? CITATION_ADDED_FIELDS_V5 : type === "crossReference" ? ["form"] : type === "footnote" ? ["id"] : [];
  const allowed = [...INLINE_ATOM_ATTRS[type]!, ...added];
  if (Object.keys(attrs).some((key) => !allowed.includes(key))) {
    errors.push({ path: `${path}.attrs`, code: "TIPTAP_CITATION_INVALID" });
    return null;
  }
  const atom: Record<string, unknown> = { type };
  for (const key of allowed) {
    // `locator`, `via` and `rq` of a citation, `content` and `id` of a footnote and `form` of a reference are optional.
    const optional = (type === "citation" && key !== "sourceId") || key === "content" || key === "id" || key === "form";
    if (optional ? !isEmpty(attrs[key]) : attrs[key] !== undefined) atom[key] = attrs[key];
  }
  return atom as InlineNodeV4;
}

function projectBlockV4(raw: unknown, path: string, ctx: Ctx): DocumentNodeV4 | null {
  const { errors } = ctx;
  if (!isPlainObject(raw)) {
    errors.push({ path, code: "TIPTAP_NODE_NOT_OBJECT" });
    return null;
  }
  const type = raw.type;
  if (typeof type !== "string" || !(TEXT_BLOCKS.has(type) || type === "box" || (isBlockAtomType(type) && (!isV5Atom(type) || ctx.version === 5)))) {
    errors.push({ path: `${path}.type`, code: "TIPTAP_UNKNOWN_NODE_TYPE" });
    return null;
  }
  const attrs = attrsOf(raw, path, errors);
  if (!attrs) return null;
  const id = resolveId(attrs, path, ctx);

  if (isBlockAtomType(type)) {
    const allowed = [NODE_ID_ATTRIBUTE, ...atomFields(type, ctx.version)];
    if (Object.keys(raw).some((key) => !LEAF_KEYS.has(key)) || !isUnmarked(raw.marks)) {
      errors.push({ path, code: "TIPTAP_CITATION_INVALID" });
      return null;
    }
    if (Object.keys(attrs).some((key) => !allowed.includes(key))) {
      errors.push({ path: `${path}.attrs`, code: "TIPTAP_CITATION_INVALID" });
      return null;
    }
    return id === null ? null : ({ type, id, ...blockAtomFromAttrs(type, attrs, ctx.version) } as DocumentNodeV4);
  }

  if (raw.content !== undefined && !Array.isArray(raw.content)) {
    errors.push({ path: `${path}.content`, code: "TIPTAP_CONTENT_NOT_ARRAY" });
    return null;
  }
  const content: unknown[] = (raw.content as unknown[] | undefined) ?? [];
  if (type === "box") {
    // Any block is read here; the validator refuses what a box cannot hold.
    const children = content.flatMap((child, i) => projectBlockV4(child, `${path}.content[${i}]`, ctx) ?? []);
    return id === null ? null : ({ type, id, kind: attrs.kind, children: children as ParagraphNodeV4[] } as DocumentNodeV4);
  }
  const children = content.flatMap((child, i) => projectInlineV4(child, `${path}.content[${i}]`, errors, ctx.version) ?? []);
  if (type === "heading" && !isHeadingLevel(attrs.level)) {
    errors.push({ path: `${path}.attrs.level`, code: "TIPTAP_HEADING_LEVEL_INVALID" });
    return null;
  }
  if (id === null) return null;
  // The validator judges the value; a code block has no such attribute.
  const look = ctx.version === 5 && !isEmpty(attrs.layout) ? { layout: attrs.layout as ParagraphLayoutValue } : {};
  const added = ctx.version === 5 ? Object.fromEntries((LIST_AND_SECTION_FIELDS.find(([block]) => block === type)?.[1] ?? [])
    .flatMap((field) => (isEmpty(attrs[field]) ? [] : [[field, attrs[field]]]))) : {};
  switch (type) {
    case "heading":
      return {
        type, id, level: attrs.level as 1 | 2 | 3, children: children as TextNodeV4[],
        // Only a chapter can be an appendix.
        ...(ctx.version === 5 && attrs.level === 1 ? keptFields(type, attrs) : {}),
        ...look,
        ...added,
      };
    case "paragraph":
      return {
        type,
        id,
        children,
        ...(isEmpty(attrs.variantGroup) ? {} : { variantGroup: attrs.variantGroup as string }),
        ...(ctx.version === 5 ? paragraphV5Fields(attrs) : {}),
        ...look,
        ...added,
      };
    case "codeBlock":
      return {
        type,
        id,
        children: children as TextNodeV4[],
        ...(isEmpty(attrs.language) ? {} : { language: attrs.language as never }),
        ...(isEmpty(attrs.caption) ? {} : { caption: attrs.caption as string }),
        ...(ctx.version === 5 ? keptFields(type, attrs) : {}),
      };
    case "bulletItem":
    case "orderedItem":
      if (ctx.version !== 5) return { type, id, children };
      return {
        type, id, children,
        ...(attrs.level == null ? {} : { level: attrs.level }),
        ...(attrs.listStyle == null ? {} : { listStyle: attrs.listStyle }),
        ...(attrs.start == null ? {} : { start: attrs.start }),
        ...look,
        ...added,
      } as DocumentNodeV4;
    default:
      return { type: type as "quote", id, children, ...look };
  }
}

/** The kept fields of a v5 heading or code block that have a value. */
function keptFields(type: string, attrs: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(keptNames(type).flatMap((key) => (isEmpty(attrs[key]) ? [] : [[key, structuredClone(attrs[key])]])));
}

/** `align`, `indent` and `style` of a v5 paragraph: `null` is absent. */
function paragraphV5Fields(attrs: Record<string, unknown>): Record<string, unknown> {
  return {
    ...(isEmpty(attrs.align) ? {} : { align: attrs.align }),
    ...(isEmpty(attrs.indent) ? {} : { indent: attrs.indent }),
    ...(isEmpty(attrs.style) ? {} : { style: attrs.style }),
  };
}

/** The cover of the document node: absent, `null` or without a value is no cover. */
function projectCover(raw: unknown, errors: InteropError[]): CoverV4 | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (!isPlainObject(raw) || !isJsonData(raw)) {
    errors.push({ path: "$.attrs.cover", code: "COVER_INVALID" });
    return undefined;
  }
  const cover = Object.fromEntries(Object.entries(raw).filter(([, value]) => !isEmpty(value)));
  return Object.keys(cover).length === 0 ? undefined : (cover as CoverV4);
}

/**
 * Projects Tiptap JSON of the v4 editor back onto a v4 document: projection,
 * `normalizeDocumentV4`, then `validateDocumentV4`. Paths of the errors of
 * the projection are in Tiptap JSON, those of the validator in the document.
 */
export function tiptapToCanonicalV4(
  json: unknown,
  idFor: IdFactory = defaultIdFactory,
  uuidFn?: () => string,
): CanonicalCandidateV4 {
  return projectDocument(json, idFor, uuidFn, 4) as CanonicalCandidateV4;
}

/** Projects Tiptap JSON of the v5 editor onto a v5 document, then `validateDocumentV5`. */
export function tiptapToCanonicalV5(
  json: unknown,
  idFor: IdFactory = defaultIdFactory,
  uuidFn?: () => string,
): CanonicalCandidateV5 {
  return projectDocument(json, idFor, uuidFn, 5) as CanonicalCandidateV5;
}

function projectDocument(
  json: unknown,
  idFor: IdFactory,
  uuidFn: (() => string) | undefined,
  version: Version,
): CanonicalCandidateV4 | CanonicalCandidateV5 {
  if (!isPlainObject(json)) return { ok: false, errors: [{ path: "$", code: "TIPTAP_NOT_OBJECT" }] };
  if (json.type !== "doc") return { ok: false, errors: [{ path: "$.type", code: "TIPTAP_ROOT_TYPE_INVALID" }] };
  if (!Array.isArray(json.content)) return { ok: false, errors: [{ path: "$.content", code: "TIPTAP_CONTENT_NOT_ARRAY" }] };

  const ctx: Ctx = { seen: new Set(), idFor, count: 0, errors: [], version };
  const nodes = (json.content as unknown[]).flatMap((raw, i) => projectBlockV4(raw, `$.content[${i}]`, ctx) ?? []);
  const { errors } = ctx;
  let sources: unknown = [];
  let cover: CoverV4 | undefined;
  let paragraphStyles: ParagraphStyle[] | null = null;
  let formulaMacros: FormulaMacro[] | undefined;
  let bibliographyGroups: unknown;
  if (json.attrs !== undefined) {
    if (!isPlainObject(json.attrs)) {
      errors.push({ path: "$.attrs", code: "TIPTAP_ATTRS_NOT_OBJECT" });
    } else {
      if (json.attrs.sources !== undefined) {
        // Checked before `normalizeDocumentV4` clones the list (see interop-v2).
        if (Array.isArray(json.attrs.sources)) {
          const sourceErrors: ValidationError[] = [];
          sources = validateSources(json.attrs.sources, sourceErrors, version);
          errors.push(...sourceErrors);
        } else {
          errors.push({ path: "$.attrs.sources", code: "SOURCES_NOT_ARRAY" });
        }
      }
      cover = projectCover(json.attrs.cover, errors);
      // Judged before the clone, like the sources; `null` is no style.
      if (version === 5 && !isEmpty(json.attrs.paragraphStyles)) {
        const styleErrors: ValidationError[] = [];
        paragraphStyles = validateParagraphStyles(json.attrs.paragraphStyles, styleErrors);
        errors.push(...styleErrors);
      }
      // Judged by the validator below; `null` is none.
      if (version === 5) bibliographyGroups = json.attrs.bibliographyGroups ?? undefined;
      const macros = json.attrs.formulaMacros;
      if (version === 5 && macros !== undefined && macros !== null) {
        const macroErrors: ValidationError[] = [];
        formulaMacros = validateFormulaMacros(macros, "$.attrs.formulaMacros", macroErrors);
        errors.push(...macroErrors);
      }
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  const normalized = normalizeDocumentV4<CanonicalDocumentV4Plus>(
    {
      schemaVersion: version === 5 ? DOCUMENT_SCHEMA_VERSION_V5 : DOCUMENT_SCHEMA_VERSION_V4,
      nodes,
      sources: sources as CanonicalDocumentV4["sources"],
      ...(cover ? { cover } : {}),
      ...(paragraphStyles ? { paragraphStyles } : {}),
      ...(formulaMacros ? { formulaMacros } : {}),
      ...(bibliographyGroups === undefined ? {} : { bibliographyGroups }),
    } as CanonicalDocumentV4Plus,
    uuidFn,
  );
  const validated = version === 5 ? validateDocumentV5(normalized) : validateDocumentV4(normalized);
  return (validated.ok ? { ok: true, doc: validated.doc } : { ok: false, errors: validated.errors }) as
    | CanonicalCandidateV4
    | CanonicalCandidateV5;
}
