import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import type { Node } from "@tiptap/pm/model";

import { derivePageFormat, type PageFormat } from "@/components/editor/pages/page-format";
import { marginsText, spacingText, typeSize } from "@/components/editor/pages/format-text";
import { pagesMessages as t } from "@/components/editor/pages/messages.hr";
import { sectionKey } from "../format-check/format-check";
import type { RulesRead } from "../format-check/format-rules-port";
import { facultyPageFormat } from "../page-format/page-format-of";
import { LITERATURE } from "../../../../../lekta/ductura/jezgra.mjs";

export type Fix = { kind: "heading" | "justify"; pos: number; label: string; block: number };

/** Check the page profile, not a zoomed screen or a file we have not inspected. */
export function pageChecks(format: PageFormat, read: RulesRead | null) {
  if (read?.kind !== "ready") return [];
  const { font, size, spacing } = read.rules;
  const expected = facultyPageFormat(read) ?? derivePageFormat({
    font: font ?? undefined, size: size ?? undefined, spacing: spacing ?? undefined,
  });
  const result: { label: string; required: string; actual: string }[] = [];
  function compare(label: string, render: (f: PageFormat) => string) {
    result.push({ label, required: render(expected), actual: render(format) });
  }
  if (expected.known.font && font) {
    const allowed = font.split(/\s+ili\s+|,|\//iu).map((name) => name.trim().toLowerCase());
    const permits = allowed.includes(format.font.trim().toLowerCase());
    result.push({ label: t.font, required: permits ? format.font : font, actual: format.font });
  }
  if (expected.known.size) compare(t.size, typeSize);
  if (expected.known.spacing) compare(t.spacing, spacingText);
  if (expected.known.margins) compare(t.margins, marginsText);
  // A verified start does not imply a particular footer position.
  if (expected.known.numbering) compare("Početak numeriranja", (f) =>
    f.numberStart === "intro" ? (f.romanFront ? t.numberRoman : t.numberIntro)
      : f.known.numbering ? t.numberAll : t.numberBody);
  return result;
}

/** Never infer a section from a substring, a citation atom, or a duplicate title. */
export function formatActions(doc: Node, read: RulesRead | null) {
  const fixes: Fix[] = [];
  if (read?.kind !== "ready") return fixes;
  const required = new Set(read.rules.requiredSections.map(sectionKey).filter(Boolean));
  const { faculty } = read;
  const justify = faculty?.rules.some((r) => r.ruleId === faculty.profileId + "--justify" &&
    r.category === "format" && r.status === "verified" && r.value === true);
  if (!required.size && !justify) return fixes;
  const headings = new Set<string>();
  const possible = new Map<string, Fix | null>();
  let bibliography = false;
  doc.forEach((node, pos, index) => {
    if (node.type.name === "heading") {
      headings.add(sectionKey(node.textContent));
      bibliography = LITERATURE.test(node.textContent.trim());
      return;
    }
    if (node.type.name !== "paragraph") return;
    const label = node.textContent.trim();
    if (!label) return;
    const block = index + 1;
    const key = sectionKey(label);
    if (required.has(key)) {
      // Changing the type must keep all meaningful attributes and every inline mark.
      const canMove = !node.attrs.variantGroup && !node.attrs.align && !node.attrs.indent &&
        node.content.size === node.textContent.length && doc.type.schema.nodes.heading?.validContent(node.content);
      possible.set(key, canMove && !possible.has(key) ? { kind: "heading", pos, label, block } : null);
    } else if (justify && !bibliography && !node.attrs.variantGroup &&
        (node.attrs.align === "right" || node.attrs.align === "center")) {
      // Unset alignment inherits the sheet style. Never call that a deviation.
      fixes.push({ kind: "justify", pos, label: label.length > 72 ? label.slice(0, 72) + "…" : label, block });
    }
  });
  const titles: Fix[] = [];
  possible.forEach((fix, key) => { if (fix && !headings.has(key)) titles.push(fix); });
  return [...titles, ...fixes];
}

/** Prepare exactly one reviewed change without dispatching it. */
export function formatActionTransaction(editor: Editor, snapshot: Node, read: RulesRead | null, fix: Fix) {
  if (editor.isDestroyed || !editor.isEditable || editor.view.composing || editor.state.doc !== snapshot) return null;
  const valid = formatActions(snapshot, read).some((item) => item.pos === fix.pos && item.kind === fix.kind);
  if (!valid) return null;
  const original = snapshot.nodeAt(fix.pos);
  if (!original) return null;
  const heading = fix.kind === "heading";
  const type = heading ? editor.schema.nodes.heading : original.type;
  if (!type) return null;
  const attrs = heading ? { nodeId: original.attrs.nodeId, level: 2 } : { ...original.attrs, align: "justify" };
  return closeHistory(editor.state.tr).setNodeMarkup(fix.pos, type, attrs);
}

/** Apply one reviewed change in an editor without a checkpoint writer. */
export function applyFormatAction(editor: Editor, snapshot: Node, read: RulesRead | null, fix: Fix) {
  const transaction = formatActionTransaction(editor, snapshot, read, fix);
  if (!transaction) return false;
  editor.view.dispatch(transaction);
  const changed = editor.state.doc.nodeAt(fix.pos);
  const expected = transaction.doc.nodeAt(fix.pos);
  return !!changed && !!expected && changed.type === expected.type && changed.content.eq(expected.content) &&
    (fix.kind === "heading" ? changed.attrs.level === 2 : changed.attrs.align === "justify");
}
