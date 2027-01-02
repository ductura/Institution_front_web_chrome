// EF-250: TEI P5 from the open sheet. Only manuscript fields are copied. In particular,
// the identifiers in the file are local to it, never journal, attachment or source ids.
import type { DocumentNodeV4, DocumentSourceV5, InlineNodeV4, CitationNodeV5 } from "../../../../../editor-core/src/document/document/schema";
import { cellCitationAt } from "../../../../../editor-core/src/document/document/schema";
import { fieldTexts } from "../../../../../editor-core/src/document/document/fields";
import { ATTRIBUTE_RULES } from "../../../../../editor-core/src/document/document/validate-marks-v4";
import { oglAlatiHr } from "./messages.hr";

const t = oglAlatiHr.export.tei;
const NS = "http://www.tei-c.org/ns/1.0";
const XML = "http://www.w3.org/XML/1998/namespace";
type Manuscript = { nodes: readonly DocumentNodeV4[]; sources?: readonly DocumentSourceV5[] };

function external(address: string): boolean {
  try {
    const url = new URL(address);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch { return false; }
}

// Only manuscript links may address mail. Keep their original URI, without
// accepting an authority or encoded control characters in mail headers.
function manuscriptLink(address: string): boolean {
  if (!ATTRIBUTE_RULES.href!(address)) return false;
  if (!address.startsWith("mailto:")) return external(address);
  return !address.startsWith("mailto://") && !/%(?:0[0-9a-f]|1[0-9a-f]|7f)/iu.test(address);
}

export function buildTei(doc: Manuscript, title: string, labels: ReadonlyMap<string, string>): string {
  const xml = document.implementation.createDocument(NS, "TEI", null);
  function add(container: Element, tag: string, text?: string, attrs: Record<string, string> = {}) {
    const el = xml.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attrs)) {
      if (name.startsWith("xml:")) el.setAttributeNS(XML, name, value);
      else el.setAttribute(name, value);
    }
    if (text !== undefined) el.textContent = text;
    container.appendChild(el);
    return el;
  }
  const root = xml.documentElement;
  const file = add(add(root, "teiHeader"), "fileDesc");
  add(add(file, "titleStmt"), "title", title.trim() || t.untitled);
  add(add(file, "publicationStmt"), "p", t.publication);
  add(add(file, "sourceDesc"), "p", t.manuscript);
  const text = add(root, "text");
  const body = add(text, "body");
  const targets = new Map(doc.nodes.map((n, i) => [n.id, "b" + (i + 1)]));
  const sources = new Map((doc.sources ?? []).map(s => [s.id, s]));
  const cited = new Map<DocumentSourceV5, string>();
  const fieldText = fieldTexts(doc, new Date());

  function cite(container: Element, citation: CitationNodeV5) {
    for (const [index, item] of [citation, ...(citation.also ?? [])].entries()) {
      if (index) container.append("; ");
      const source = sources.get(item.sourceId);
      if (!source) { add(container, "gap", undefined, { reason: "missingSource" }); continue; }
      const id = cited.get(source) ?? "s" + (cited.size + 1);
      cited.set(source, id);
      if (item.prefix) container.append(item.prefix + " ");
      const ref = add(container, "ref", undefined, { type: "bibl", target: "#" + id });
      const authors = item.suppressAuthor ? "" : source.authors?.map(a => a.kind === "person" ? a.family : a.name).join(", ");
      ref.append([authors, source.year].filter(Boolean).join(" ") || source.title);
      if (item.locator) {
        ref.append(", ");
        add(ref, "seg", item.locator, { type: "locator", subtype: item.locatorKind ?? "page" });
      }
      if (item.via) add(ref, "note", item.via, { type: "via" });
      if (item.suffix) container.append(" " + item.suffix);
    }
  }

  function inline(container: Element, children: readonly InlineNodeV4[]) {
    for (const node of children) {
      if (node.type === "text") {
        let run = container;
        for (const mark of node.marks) {
          if (typeof mark === "string") {
            if (mark !== "imported") run = add(run, "hi", undefined, { rend: mark });
          } else if (mark.type === "lang") run = add(run, "seg", undefined, { "xml:lang": mark.lang });
          else if (mark.type === "highlight") run = add(run, "hi", undefined, { rend: "highlight" });
          else if (mark.type === "link" && manuscriptLink(mark.href)) run = add(run, "ref", undefined, { target: mark.href });
        }
        run.append(node.text);
      } else if (node.type === "hardBreak") {
        add(container, "lb");
      } else if (node.type === "footnote") {
        const note = add(container, "note", undefined, { place: "foot" });
        if (node.content) inline(note, node.content);
        else note.append(node.text);
      } else if (node.type === "citation") cite(container, node);
      else if (node.type === "inlineFormula") add(container, "formula", node.tex, { notation: "TeX" });
      else if (node.type === "field") add(container, "seg", fieldText(node), { type: "field", subtype: node.field });
      else {
        const target = targets.get(node.targetId);
        const label = labels.get(node.targetId);
        if (target && label) add(container, "ref", label, { target: "#" + target });
        else add(container, "gap", undefined, { reason: "missingTarget" });
      }
    }
  }

  const sections = [{ level: 0, element: body }];
  let list: Element | undefined;
  for (const node of doc.nodes) {
    const id = { "xml:id": targets.get(node.id)! };
    if (node.type === "heading") {
      while (sections.at(-1)!.level >= node.level) sections.pop();
      const section = add(sections.at(-1)!.element, "div", undefined, { ...id, n: String(node.level) });
      inline(add(section, "head"), node.children);
      sections.push({ level: node.level, element: section });
      list = undefined;
      continue;
    }
    const section = sections.at(-1)!.element;
    if (node.type === "orderedItem" || node.type === "bulletItem") {
      const type = node.type === "orderedItem" ? "ordered" : "unordered";
      if (list?.getAttribute("type") !== type) list = add(section, "list", undefined, { type });
      // The label of a checklist item (v5 §2.20): whether it is ticked belongs to the work, not to its look.
      const box: Record<string, string> = node.type === "bulletItem" && node.checked !== undefined ? { n: node.checked ? "☒" : "☐" } : {};
      inline(add(list, "item", undefined, { ...id, ...box, rend: "level-" + (node.level ?? 0) }), node.children);
      continue;
    }
    list = undefined;
    switch (node.type) {
      case "paragraph": inline(add(section, "p", undefined, id), node.children); break;
      case "quote": inline(add(section, "quote", undefined, id), node.children); break;
      case "pageBreak": add(section, "pb", undefined, id); break;
      case "horizontalRule": add(section, "milestone", undefined, { ...id, unit: "rule" }); break;
      case "formula": add(add(section, "p", undefined, id), "formula", node.tex, { notation: "TeX", rend: "display" }); break;
      case "codeBlock": {
        const block = add(section, "ab", undefined, { ...id, type: "code" });
        if (node.caption) add(block, "label", node.caption);
        add(block, "code", node.children.map(c => c.text).join(""), { "xml:space": "preserve", ...(node.language ? { lang: node.language } : {}) });
        break;
      }
      case "music": {
        const block = add(section, "ab", undefined, { ...id, type: "music" });
        if (node.caption) add(block, "label", node.caption);
        add(block, "code", node.source, { "xml:space": "preserve", lang: node.notation });
        break;
      }
      case "box": {
        const box = add(section, "floatingText", undefined, { ...id, type: node.kind });
        const content = add(box, "body");
        for (const paragraph of node.children) inline(add(content, "p"), paragraph.children);
        break;
      }
      case "image": {
        const figure = add(section, "figure", undefined, id);
        if (node.title) add(figure, "head", node.title);
        add(figure, "figDesc", node.alt || t.image);
        if (node.source) add(figure, "note", node.source, { type: "source" });
        break;
      }
      case "table": {
        const table = add(section, "table", undefined, id);
        if (node.title) add(table, "head", node.title);
        const covered = new Set<string>();
        for (const merge of node.merges ?? []) {
          for (let i = 0; i < merge.rowSpan; i++) for (let j = 0; j < merge.columnSpan; j++) {
            if (i || j) covered.add((merge.row + i) + "," + (merge.column + j));
          }
        }
        node.rows.forEach((cells, r) => {
          const row = add(table, "row", undefined, { role: node.header && !r ? "label" : "data" });
          cells.forEach((cell, c) => {
            if (covered.has(r + "," + c)) return;
            const span = node.merges?.find(m => m.row === r && m.column === c);
            const el = add(row, "cell", cell, span ? { rows: String(span.rowSpan), cols: String(span.columnSpan) } : {});
            const own = cellCitationAt(node, r, c);
            if (own) { if (cell) el.append(" "); cite(el, own); }
          });
        });
        if (node.source) add(table, "note", node.source, { type: "source" });
        break;
      }
    }
  }

  if (cited.size) {
    const bibliography = add(add(text, "back"), "listBibl");
    for (const [s, id] of cited) {
      const entry = add(bibliography, "bibl", undefined, { "xml:id": id, type: s.type });
      for (const a of s.authors ?? []) add(entry, "author", a.kind === "person" ? a.family + ", " + a.given : a.name);
      add(entry, "title", s.title);
      if (s.year) add(entry, "date", String(s.year));
      if (s.bookTitle || s.journal) add(entry, "title", s.bookTitle ?? s.journal, { level: s.journal ? "j" : "m" });
      for (const e of s.editors ?? []) add(entry, "editor", e.family + ", " + e.given);
      for (const a of s.translator ?? []) add(entry, "editor", a.family + ", " + a.given, { role: "translator" });
      if (s.edition) add(entry, "edition", s.edition);
      if (s.series) add(entry, "title", s.series, { level: "s" });
      if (s.place) add(entry, "pubPlace", s.place);
      if (s.publisher) add(entry, "publisher", s.publisher);
      for (const unit of ["volume", "issue", "pages"] as const) if (s[unit]) add(entry, "biblScope", s[unit], { unit });
      if (s.doi) add(entry, "idno", s.doi, { type: "DOI" });
      if (s.isbn) add(entry, "idno", s.isbn, { type: "ISBN" });
      if (s.url && external(s.url)) add(entry, "ref", s.url, { target: s.url });
      if (s.accessed) add(entry, "date", s.accessed, { type: "accessed" });
    }
  }
  const serialized = new XMLSerializer().serializeToString(xml);
  if (/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(serialized)) throw new Error("Invalid XML character");
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + serialized;
}
