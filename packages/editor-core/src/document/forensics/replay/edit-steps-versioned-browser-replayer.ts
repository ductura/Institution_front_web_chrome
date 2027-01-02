import { getSchema } from "@tiptap/core";
import { Fragment, type Node as PmNode, type Schema } from "@tiptap/pm/model";

import { createEditorExtensionsV2, createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../editor/schema";
import { canonicalToTiptapV2, tiptapToCanonicalV2 } from "../../../editor/interop-v2";
import { canonicalToTiptapV3, tiptapToCanonicalV3 } from "../../../editor/interop-v3";
import { INDEX_TERM_ATTRS, keptNames } from "../../../editor/kept-fields";
import { canonicalToTiptapV4, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../../editor/interop-v4";
import { validateVersionedDocument } from "../../document";
import {
  EDIT_STEP_FORMAT_V2,
  EDIT_STEP_FORMAT_V3,
  EDIT_STEP_FORMAT_V4,
  EDIT_STEP_FORMAT_V5,
  parseEditSteps,
  type EditStepV5,
  type EditStepV4,
} from "../../document/edit-step";
import { LAYOUT_BLOCKS } from "../../document/layout-v5";
import { LIST_AND_SECTION_FIELDS } from "../../document/section-v5";
import { validateDocumentV4, validateDocumentV5 } from "../../document/validate-v4";
import { MAX_DOCUMENT_SOURCES, TABLE_LOOK_FIELDS, TABLE_CELL_ALIGN_FIELDS, CITATION_ADDED_FIELDS_V5, type DocumentSourceV5 } from "../../document/schema";
import { sha256WebCrypto } from "../crypto";
import { EvidenceContentNotSupportedV2, type AsyncEvidenceStepReplayerV2 } from "../evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../jcs";
import { settleBlocks } from "./block-cache";
import { applyPmStep, checkContentStep, namesUnknownType, refuse, type RemovedRangeClaim } from "./edit-steps-v1-rules";
import { checkBlockIdentity, checkContentStepV4, coverCanonical } from "./edit-steps-v4-rules";

export type AcademicSchemaVersion = 2 | 3 | 4 | 5;
export const academicStepFormat = {
  2: EDIT_STEP_FORMAT_V2,
  3: EDIT_STEP_FORMAT_V3,
  4: EDIT_STEP_FORMAT_V4,
  5: EDIT_STEP_FORMAT_V5,
} as const;

const schemas = new Map<AcademicSchemaVersion, Schema>();

function replaySchema(version: AcademicSchemaVersion): Schema {
  const cached = schemas.get(version);
  if (cached) return cached;
  const schema = getSchema(
    version === 5 ? createEditorExtensionsV5() : version === 4 ? createEditorExtensionsV4() : version === 3 ? createEditorExtensionsV3() : createEditorExtensionsV2(),
  );
  schemas.set(version, schema);
  return schema;
}

function isInlineAtom(node: PmNode): boolean {
  return node.isInline && node.isAtom && !node.isText;
}

export function unmarkInlineAtoms(doc: PmNode): PmNode {
  let hasMarks = false;
  doc.descendants((node) => {
    hasMarks ||= isInlineAtom(node) && node.marks.length > 0;
    return !hasMarks;
  });
  if (!hasMarks) return doc;
  // Recursive, so a paragraph in a box (v4) is cleaned like a top-level one.
  const clean = (node: PmNode): PmNode => {
    if (isInlineAtom(node)) return node.mark([]);
    if (node.isLeaf) return node;
    const children: PmNode[] = [];
    node.forEach((child) => children.push(clean(child)));
    return node.copy(Fragment.from(children));
  };
  return clean(doc);
}

/** Converts slice atoms between canonical step JSON and ProseMirror JSON. */
export function mapStepAtoms(schema: Schema, value: unknown, toPm: boolean): unknown {
  if (Array.isArray(value)) return value.map((item) => mapStepAtoms(schema, item, toPm));
  if (typeof value !== "object" || value === null) return value;
  const object = value as Record<string, unknown>;
  const node = typeof object.type === "string" ? schema.nodes[object.type] : undefined;
  // A mark: the words an index entry does not have are left out of the step and read back as `null`.
  if (object.type === "indexTerm" && schema.marks.indexTerm) {
    const given = (object.attrs ?? {}) as Record<string, unknown>;
    const attrs = INDEX_TERM_ATTRS.flatMap((key) => (toPm || given[key] != null ? [[key, given[key] ?? null]] : []));
    return { type: object.type, attrs: Object.fromEntries(attrs) };
  }
  // Inline atoms (v2 and later) and atom blocks (v4): document form <-> ProseMirror form.
  if (node?.isAtom && !node.isText && (node.isInline || Object.hasOwn(object, "nodeId") || Object.hasOwn(object, "attrs"))) {
    if (toPm) {
      const attrs = Object.fromEntries(Object.keys(node.spec.attrs ?? {}).map((key) => [key, object[key] ?? null]));
      // ProseMirror writes a node without attributes (a line break) without `attrs`.
      return Object.keys(attrs).length === 0 ? { type: object.type } : { type: object.type, attrs };
    }
    if (object.marks !== undefined || object.content !== undefined) refuse("invalid_atom");
    // An atom block always names its id, `null` while it has none.
    const attrs = Object.entries((object.attrs ?? {}) as Record<string, unknown>).filter(
      ([key, value]) => value !== null || (!node.isInline && key === "nodeId"),
    );
    return { ...Object.fromEntries(attrs), type: object.type };
  }
  const mapped = Object.fromEntries(Object.entries(object).map(([key, item]) => [key, mapStepAtoms(schema, item, toPm)]));
  const kept = node?.isTextblock ? keptNames(node.name).filter((key) => key in (node.spec.attrs ?? {})) : [];
  if (kept.length > 0 && mapped.attrs) {
    const attrs = { ...(mapped.attrs as Record<string, unknown>) };
    for (const key of kept) {
      if (toPm) attrs[key] ??= null;
      else if (attrs[key] === null) delete attrs[key];
    }
    mapped.attrs = attrs;
  }
  return mapped;
}

// A v5 slice from before list styles or `layout` lacks these optional attributes. Fill
// only their PM defaults for both the continuity checks and step decoding.
type SliceNode = { type: string; attrs?: Record<string, unknown>; content?: unknown };
function withPmDefaults(node: SliceNode): SliceNode {
  // A box holds paragraphs, which have `layout` too.
  if (node.type === "box" && Array.isArray(node.content)) return { ...node, content: (node.content as SliceNode[]).map(withPmDefaults) };
  // `nodeAt` compares a written block with the one it continues, which has every kept attribute.
  const kept = node.type === "heading" || node.type === "codeBlock" ? Object.fromEntries(keptNames(node.type).map((key) => [key, null])) : {};
  if (node.type === "codeBlock") return { ...node, attrs: { ...kept, ...node.attrs } };
  if (!(LAYOUT_BLOCKS as readonly string[]).includes(node.type)) return node;
  const list = node.type === "orderedItem" ? { listStyle: null, start: null } : node.type === "bulletItem" ? { listStyle: null } : node.type === "paragraph" ? { style: null } : {};
  const added = LIST_AND_SECTION_FIELDS.find(([type]) => type === node.type)?.[1] ?? [];
  return { ...node, attrs: { layout: null, ...list, ...Object.fromEntries(added.map((field) => [field, null])), ...kept, ...node.attrs } };
}
export function withBlockDefaults(step: EditStepV5): EditStepV5 {
  if (!("slice" in step) || !step.slice) return step;
  const content = (step.slice.content as SliceNode[]).map(withPmDefaults) as typeof step.slice.content;
  return { ...step, slice: { ...step.slice, content } };
}

async function applySourceStep(
  doc: PmNode,
  step: Extract<EditStepV5, { stepType: "sourceSet" | "sourceRemove" }>,
): Promise<PmNode> {
  const sources = doc.attrs.sources as readonly DocumentSourceV5[];
  const id = step.stepType === "sourceSet" ? step.source.id : step.sourceId;
  const index = sources.findIndex((source) => source.id === id);
  let next: readonly DocumentSourceV5[];
  if (index < 0) {
    if (step.stepType === "sourceRemove" || "removedSha256" in step || sources.length >= MAX_DOCUMENT_SOURCES) {
      refuse("invalid_source_change");
    }
    next = [...sources, step.source];
  } else {
    const old = canonicalizeJcs(sources[index]);
    if (await sha256WebCrypto(old) !== step.removedSha256) refuse("removed_range_hash");
    if (step.stepType === "sourceSet" && canonicalizeJcs(step.source) === old) refuse("step_changes_nothing");
    next = step.stepType === "sourceRemove"
      ? sources.filter((_, i) => i !== index)
      : sources.map((source, i) => i === index ? step.source : source);
  }
  return doc.type.create({ ...doc.attrs, sources: next }, doc.content);
}

function noNewId(): never {
  return refuse("block_identity");
}

/**
 * The cover (contract v4 §9, point 7) and the paragraph styles of v5 (§9) are set whole, or removed, and the old
 * value's hash is checked.
 */
async function applyWholeValueStep(
  doc: PmNode,
  step: Extract<EditStepV5, { stepType: "coverSet" | "paragraphStylesSet" }>,
): Promise<PmNode> {
  const [attr, value] = step.stepType === "coverSet"
    ? ["cover", step.cover] as const
    : ["paragraphStyles", step.paragraphStyles] as const;
  const refused = step.stepType === "coverSet" ? "invalid_cover_change" : "invalid_paragraph_styles_change";
  const old: unknown = doc.attrs[attr];
  if (old === null || old === undefined) {
    if (step.removedSha256 !== undefined || value === undefined) refuse(refused);
  } else {
    if (step.removedSha256 === undefined) refuse(refused);
    const canonical = coverCanonical(old);
    if (await sha256WebCrypto(canonical) !== step.removedSha256) refuse("removed_range_hash");
    if (value !== undefined && canonicalizeJcs(value as unknown as JcsJsonValue) === canonical) refuse("step_changes_nothing");
  }
  return doc.type.create({ ...doc.attrs, [attr]: value ?? null }, doc.content);
}

/** Server v5 §9: the list of macros is set whole, or removed, like the cover. */
async function applyFormulaMacrosStep(doc: PmNode, step: Extract<EditStepV5, { stepType: "formulaMacrosSet" }>): Promise<PmNode> {
  const old: unknown = doc.attrs.formulaMacros;
  if (old === null || old === undefined) {
    if (step.removedSha256 !== undefined || step.formulaMacros === undefined) refuse("invalid_macros_change");
  } else {
    if (step.removedSha256 === undefined) refuse("invalid_macros_change");
    const canonical = canonicalizeJcs(old as JcsJsonValue);
    if (await sha256WebCrypto(canonical) !== step.removedSha256) refuse("removed_range_hash");
    if (step.formulaMacros !== undefined && canonicalizeJcs(step.formulaMacros as JcsJsonValue) === canonical) refuse("step_changes_nothing");
  }
  return doc.type.create({ ...doc.attrs, formulaMacros: step.formulaMacros ?? null }, doc.content);
}

/** A single schema wrote the entire removal (§11.1). Only omit groups actually
 * missing from a historical client, and never one with a non-null value. */
type Group = readonly [type: string, fields: readonly string[]];
const note: Group = ["footnote", ["content"]];
const alt: Group = ["image", ["alt"]];
const side: Group = ["image", ["chartSource", "wrap"]];
const widths: Group = ["table", ["columnWidths"]];
const look: Group = ["table", TABLE_LOOK_FIELDS];
const cells: Group = ["table", TABLE_CELL_ALIGN_FIELDS];
// Without `purpose`: the signed range leaves it out when no citation has one (`removedRangeCanonical`).
const citation: Group = ["citation", CITATION_ADDED_FIELDS_V5.filter((field) => field !== "purpose")];
const lists: Group[] = [["bulletItem", ["listStyle"]], ["orderedItem", ["listStyle", "start"]]];
const previous = [citation, cells, ...lists, look];
const beforeLayout = [
  ...[[citation, cells], [cells], [citation], []].flatMap(groups => [[...groups, ...lists], groups]),
  previous, [...previous, widths, side], [...previous, widths, side, alt],
].flatMap(groups => [[note, ...groups], groups]);
// §11.1 p8: a schema that knows `layout` has every earlier field, so one without an earlier field lacks `layout` too.
const layouts: Group[] = LAYOUT_BLOCKS.map((type) => [type, ["layout"]]);
// §2.19 to §2.22 came all together, with `layout` or after it: a schema without any older field lacks them too.
const added: Group[] = LIST_AND_SECTION_FIELDS.map(([type, fields]) => [type, fields]);
const omitted = [[], [note], layouts, ...beforeLayout.map((groups) => [...layouts, ...groups])].map((groups) => [...groups, ...added]);

type RangeNode = { type: string; attrs?: Record<string, unknown>; content?: RangeNode[] };
export function* olderRemovedRangeForms(canonical: string): Generator<string, void, void> {
  const range = JSON.parse(canonical) as RangeNode;
  const nodes: RangeNode[] = [];
  const collect = (content?: RangeNode[]) => {
    if (Array.isArray(content)) for (const node of content) {
      nodes.push(node);
      collect(node.content);
    }
  };
  collect(range.content);
  const empty = new Map<Group, Record<string, unknown>[]>();
  const valued = new Set<Group>();
  for (const group of new Set(omitted.flat())) {
    const [type, fields] = group;
    const matches = nodes.flatMap(node => node.type === type && node.attrs &&
      fields.every(field => Object.hasOwn(node.attrs!, field)) ? [node.attrs] : []);
    if (!matches.length) continue;
    if (matches.every(attrs => fields.every(field => attrs[field] === null))) empty.set(group, matches);
    else valued.add(group);
  }
  const seen = new Set<string>();
  for (const groups of omitted) {
    if (groups.some(group => valued.has(group))) continue;
    const missing = groups.filter(group => empty.has(group));
    const key = missing.map(([type, fields]) => type + "." + fields[0]).join(",");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    for (const group of missing) for (const attrs of empty.get(group)!) for (const field of group[1]) delete attrs[field];
    yield canonicalizeJcs(range as unknown as JcsJsonValue);
    for (const group of missing) for (const attrs of empty.get(group)!) for (const field of group[1]) attrs[field] = null;
  }
}

async function isRemovedRange(claim: RemovedRangeClaim, version: AcademicSchemaVersion): Promise<boolean> {
  if (await sha256WebCrypto(claim.canonical) === claim.recorded) return true;
  if (version !== 5) return false;
  for (const form of olderRemovedRangeForms(claim.canonical)) if (await sha256WebCrypto(form) === claim.recorded) return true;
  return false;
}

export function createBrowserAcademicReplayer(version: AcademicSchemaVersion): AsyncEvidenceStepReplayerV2<PmNode> {
  const schema = replaySchema(version);
  const transactionFormat = academicStepFormat[version];
  return {
    transactionFormat,
    load(canonical) {
      let json: Record<string, unknown>;
      if (version >= 4) {
        // v5 (ED-OGL-POPISI) is the v4 family with its own validator: a v4 document never loads as v5.
        const valid = version === 5 ? validateDocumentV5(canonical) : validateDocumentV4(canonical);
        if (!valid.ok) refuse("invalid_document");
        json = canonicalToTiptapV4(valid.doc);
      } else {
        const valid = validateVersionedDocument(canonical);
        if (!valid.ok || valid.doc.schemaVersion !== version) refuse("invalid_document");
        json = valid.doc.schemaVersion === 3 ? canonicalToTiptapV3(valid.doc) : canonicalToTiptapV2(valid.doc);
      }
      const doc = schema.nodeFromJSON(json);
      doc.check();
      return doc;
    },
    async apply(doc, event) {
      const parsed = parseEditSteps(transactionFormat, event.steps) as
        | { ok: true; steps: EditStepV5[] }
        | { ok: false; code: string };
      if (!parsed.ok) {
        if (namesUnknownType(event.steps, schema)) throw new EvidenceContentNotSupportedV2(parsed.code);
        refuse(parsed.code);
      }
      for (const parsedStep of parsed.steps) {
        const step = version === 5 ? withBlockDefaults(parsedStep) : parsedStep;
        if (step.stepType === "sourceSet" || step.stepType === "sourceRemove") {
          doc = await applySourceStep(doc, step);
          continue;
        }
        if (step.stepType === "bibliographyGroupsSet") {
          const next = step.bibliographyGroups ?? null;
          if ((doc.attrs.bibliographyGroups ?? null) === next) refuse("step_changes_nothing");
          doc = doc.type.create({ ...doc.attrs, bibliographyGroups: next }, doc.content);
          continue;
        }
        if (step.stepType === "formulaMacrosSet") {
          doc = await applyFormulaMacrosStep(doc, step);
          continue;
        }
        if (step.stepType === "coverSet" || step.stepType === "paragraphStylesSet") {
          doc = await applyWholeValueStep(doc, step);
          continue;
        }
        const checks = version >= 4 ? checkContentStepV4(doc, step) : checkContentStep(doc, step as never);
        for (const claim of checks) {
          if (!(await isRemovedRange(claim, version))) refuse("removed_range_hash");
        }
        const json: Record<string, unknown> = { ...step };
        delete json.removedSha256;
        if ("slice" in json) json.slice = mapStepAtoms(schema, json.slice, true);
        if ("mark" in json) json.mark = mapStepAtoms(schema, json.mark, true);
        doc = settleBlocks(applyPmStep(doc, json), unmarkInlineAtoms);
      }
      return doc;
    },
    toCanonical(doc) {
      if (version >= 4) {
        // Obligation 4 at any depth: every block, atoms and box paragraphs included, has its own id.
        checkBlockIdentity(doc);
        const candidate = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(doc.toJSON(), noNewId);
        if (!candidate.ok) refuse("invalid_document");
        if (!doc.eq(schema.nodeFromJSON(canonicalToTiptapV4(candidate.doc)))) refuse("invalid_document");
        return candidate.doc as unknown as JcsJsonValue;
      }
      const candidate = version === 3
        ? tiptapToCanonicalV3(doc.toJSON(), noNewId)
        : tiptapToCanonicalV2(doc.toJSON(), noNewId);
      if (!candidate.ok) refuse("invalid_document");
      const json = candidate.doc.schemaVersion === 3
        ? canonicalToTiptapV3(candidate.doc)
        : canonicalToTiptapV2(candidate.doc);
      if (!doc.eq(schema.nodeFromJSON(json))) refuse("invalid_document");
      return candidate.doc as unknown as JcsJsonValue;
    },
  };
}
