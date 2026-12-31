import { closeHistory } from "@tiptap/pm/history";
import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import { storableText } from "@/editor/storable-text";
import { workPartsMessages as t } from "./messages.hr";
import type { WorkParts, WorkTextPart } from "./WorkPartsDialog";

export const TEXT_PARTS = ["declaration", "dedication", "acknowledgments", "biography"] as const;
const DISPLAY_PARTS = ["abbreviations", "romanNumerals", "endnotes", "index"] as const;
export type WorkPartsDisplay = Pick<WorkParts, typeof DISPLAY_PARTS[number]>;

type Section = { from: number; body: number; to: number; text: string; empty: boolean };
type Sections = Partial<Record<WorkTextPart, Section>>;

export function frontStart(doc: Node): number {
  const first = doc.firstChild;
  return first?.type.name === "heading" && first.attrs.level === 1 ? first.nodeSize : 0;
}

function sectionsOf(doc: Node, includeText = true): Sections | null {
  const headings: { key: WorkTextPart | undefined; section: Section }[] = [];
  let current: Section | undefined;
  doc.forEach((node, pos) => {
    if (node.type.name === "heading") {
      const key = node.attrs.level === 2 ? TEXT_PARTS.find((name) => t[name] === node.textContent) : undefined;
      const body = pos + node.nodeSize;
      current = { from: pos, body, to: body, text: "", empty: true };
      headings.push({ key, section: current });
    } else if (current) {
      current.to = pos + node.nodeSize;
      if (node.type.name !== "paragraph" || node.content.size > 0) current.empty = false;
    }
  });

  const sections: Sections = {};
  const start = frontStart(doc);
  const front = headings.findIndex(({ section }) => section.from === start);
  let previous = -1;
  for (const { key, section } of front < 0 ? [] : headings.slice(front)) {
    if (!key || key === "biography") break;
    const order = TEXT_PARTS.indexOf(key);
    if (order <= previous) return null;
    previous = order;
    sections[key] = section;
  }
  const last = headings.at(-1);
  if (last?.key === "biography") {
    if (headings.at(-2)?.key === "biography") return null;
    sections.biography = last.section;
  }

  if (includeText) {
    for (const section of Object.values(sections)) {
      section.text = doc.textBetween(section.body, section.to, "\n", "");
    }
  }
  return sections;
}

export function workPartPositions(doc: Node): Partial<Record<WorkTextPart, Pick<Section, "from" | "to" | "empty">>> {
  return sectionsOf(doc, false) ?? {};
}

export function readWorkParts(doc: Node, display: WorkPartsDisplay): WorkParts | null {
  const sections = sectionsOf(doc);
  if (!sections) return null;
  const part = (key: WorkTextPart) => ({ enabled: !!sections[key], text: sections[key]?.text ?? "" });
  return { ...display, declaration: part("declaration"), dedication: part("dedication"), acknowledgments: part("acknowledgments"), biography: part("biography") };
}

function effectivePartText(key: WorkTextPart, text: string): string {
  const input = storableText(text).replace(/\r\n?/g, "\n");
  return key === "declaration" && !input.trim() ? t.declarationTemplate : input;
}

/** A same-name heading in the right slot can still contain ordinary text. */
export function overwritesWorkPart(original: WorkParts, next: WorkParts): boolean {
  return TEXT_PARTS.some((key) => {
    const before = original[key];
    const after = next[key];
    return before.enabled && (!after.enabled || (before.text !== after.text && before.text !== effectivePartText(key, after.text)));
  });
}

export function insertWorkPartBlocks(tr: Transaction, pos: number, blocks: Node[]): boolean {
  if (pos === 0) {
    tr.insert(pos, blocks);
    return true;
  }
  let previous = tr.doc.resolve(pos).nodeBefore;
  if (!previous?.isTextblock) {
    const { codeBlock } = tr.doc.type.schema.nodes;
    const first = blocks[0];
    if (!codeBlock || !first?.isTextblock) return false;
    // At a V4 atom boundary the evidence format allows a whole code block.
    // Change its markup and fill it within this transaction, before it is shown.
    tr.insert(pos, codeBlock.create());
    tr.setNodeMarkup(pos, first.type, first.attrs);
    tr.replaceWith(pos + 1, pos + 1, first.content);
    previous = tr.doc.nodeAt(pos);
    pos += first.nodeSize;
    blocks = blocks.slice(1);
    if (!blocks.length) return true;
  }
  if (!previous) return false;
  // Evidence writes text blocks at a boundary as a split at the end of the preceding block.
  const split = new Slice(Fragment.fromArray([previous.copy(Fragment.empty), ...blocks]), 1, 1);
  tr.replace(pos - 1, pos - 1, split);
  return true;
}

/** Updates named sections in a single editor transaction. Text in other sections stays in place. */
export function writeWorkParts(tr: Transaction, value: WorkParts): boolean {
  const sections = sectionsOf(tr.doc);
  const schema = tr.doc.type.schema;
  const { heading, paragraph } = schema.nodes;
  if (!sections || !heading || !paragraph) return false;
  // Without a heading the following prose would reopen as part of the dedication
  // and could be deleted along with it. An empty starting paragraph is harmless.
  if (value.dedication?.enabled && !sections.dedication && !sections.declaration) {
    for (let pos = frontStart(tr.doc); pos < tr.doc.content.size;) {
      const block = tr.doc.nodeAt(pos);
      if (!block || block.type === heading) break;
      if (block.type !== paragraph || block.content.size) return false;
      pos += block.nodeSize;
    }
  }
  closeHistory(tr);
  for (const key of TEXT_PARTS) {
    const section = sections[key];
    const part = value[key];
    if (!part) continue;
    if (!part.enabled) {
      if (section) tr.delete(tr.mapping.map(section.from), tr.mapping.map(section.to));
      continue;
    }
    if (section?.text === part.text) continue;
    const effective = effectivePartText(key, part.text);
    if (section?.text === effective) continue;
    const paragraphs = effective.split("\n").map((line) => paragraph.create(null, line ? schema.text(line) : undefined));
    if (section) {
      const from = tr.mapping.map(section.body);
      const to = tr.mapping.map(section.to);
      let richContent = false;
      tr.doc.nodesBetween(from, to, (node) => {
        if (node.type !== paragraph && (!node.isText || node.marks.length > 0)) richContent = true;
      });
      if (richContent) return false;
      if (from !== to) tr.delete(from, to);
      if (!insertWorkPartBlocks(tr, from, paragraphs)) return false;
    } else {
      const front = sectionsOf(tr.doc, false);
      if (!front) return false;
      const after = key === "acknowledgments" ? front.dedication ?? front.declaration
        : key === "dedication" ? front.declaration : undefined;
      const pos = key === "biography" ? tr.doc.content.size : after?.to ?? frontStart(tr.doc);
      const title = heading.create({ level: 2 }, schema.text(t[key]));
      if (!insertWorkPartBlocks(tr, pos, [title, ...paragraphs])) return false;
    }
  }
  return true;
}

export function readWorkPartsDisplay(storageKey: string): WorkPartsDisplay {
  let stored: Partial<WorkPartsDisplay> | null = null;
  try {
    stored = JSON.parse(localStorage.getItem(storageKey) ?? "null");
  } catch {
    // Missing or unreadable preferences use the default display.
  }
  return {
    abbreviations: stored?.abbreviations === true, romanNumerals: stored?.romanNumerals === true,
    endnotes: stored?.endnotes === true, index: stored?.index === true,
  };
}

// ED-79: what is drawn from the display parts on the sheet (the "Popis kratica" box) hears a change at once.
const displayListeners = new Set<() => void>();

export function subscribeWorkPartsDisplay(listener: () => void): () => void {
  displayListeners.add(listener);
  return () => { displayListeners.delete(listener); };
}

export function writeWorkPartsDisplay(storageKey: string, current: WorkPartsDisplay, next: WorkPartsDisplay): boolean {
  if (DISPLAY_PARTS.every((key) => next[key] === current[key])) return true;
  const display = Object.fromEntries(DISPLAY_PARTS.map((key) => [key, next[key]]));
  try {
    localStorage.setItem(storageKey, JSON.stringify(display));
  } catch {
    return false;
  }
  for (const listener of displayListeners) listener();
  return true;
}
