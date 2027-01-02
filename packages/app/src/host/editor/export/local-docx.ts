// LM-E1-WEB: a work as a .docx built in the browser, without a server. A pure function of the canonical document,
// the citation style, the title page Lekta composed and the pictures; the same input gives the same bytes. What it
// cannot write refuses the export with a reason, it is never left out.
import type { CaptionNumber } from "../../../../../editor-core/src/editor/appendix-numbers";
import { letterPosition } from "../../../../../editor-core/src/lists/numbering";
import { tableAlignment } from "../../../../../editor-core/src/document/document/table-alignment";
import type {
  DocumentNodeV4, InlineNodeV4, MarkV4, TableNode, ImageNode,
} from "../../../../../editor-core/src/document/document/index.ts";
import { fieldTexts } from "../../../../../editor-core/src/document/document/fields.ts";
import { sourceLine } from "../../../../../editor-core/src/document/source-line";
import { USUAL_CAPTIONS, type CaptionPlaces } from "../page-format/caption-places";
import { cellCitationAt, DOCUMENT_COLOR_HEX, LIST_LEVELS, MAX_LIST_START } from "../../../../../editor-core/src/document/document/schema.ts";
import { INDENT_STEP_TWIPS, LIST_BASE_TWIPS, LIST_HANG_TWIPS } from "../../../../../editor-core/src/lists/indent-step.ts";
import type { TexCitations } from "../stem/latex";
import { writeZip, type TitleLine, type TitlePageModel } from "./local-lekta.mjs";
import {
  SAFE_LINK, citer, endsWithLiterature, labelsOf, listPlaces, nodesOf, xmlSafe, type ExportDocument, type Labels, type ListPlace,
} from "./local-model";
import { localExportText as t } from "./messages.hr";
import { everyRowFits } from "./table-fit";

export type LocalImage = {
  readonly bytes: Uint8Array; readonly mediaType: "image/png" | "image/jpeg";
  readonly pixelWidth: number; readonly pixelHeight: number;
};
export type Margins = { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
export type DocxInput = {
  readonly doc: ExportDocument;
  readonly citations: TexCitations;
  readonly titlePage?: TitlePageModel;
  readonly marginsCm?: Margins;
  /** Where the faculty wants the titles; the usual places without it. */
  readonly captions?: CaptionPlaces;
  /** Keyed by attachment id. */
  readonly images?: ReadonlyMap<string, LocalImage>;
};
/** What the file holds in a simpler form than the editor shows it. */
export type ExportNote = "formula-as-tex" | "broken-reference" | "broken-citation";
export type DocxResult =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly notes: readonly ExportNote[] }
  | { readonly ok: false; readonly reason: "image" | "unsupported" | "source" };

const DEFAULT_MARGINS: Margins = { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 };
const PAGE = { width: 11906, height: 16838 } as const; // A4 in twips
const EMU_PER_TWIP = 635;
const twips = (cm: number): number => Math.round(cm * 567);
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";

class Unsupported extends Error {
  constructor(readonly reason: "image" | "unsupported") { super(reason); }
}

type Relation = { id: string; type: string; target: string; external: boolean };

type Ctx = {
  readonly labels: Labels;
  readonly captions: CaptionPlaces;
  readonly cite: ReturnType<typeof citer>;
  readonly fieldText: ReturnType<typeof fieldTexts>;
  readonly images: ReadonlyMap<string, LocalImage>;
  /** The runs of each footnote. */
  readonly footnotes: string[];
  readonly rels: Relation[];
  /** Footnotes are a part of their own, so a link in one is a relation of that part. */
  readonly footnoteRels: Relation[];
  readonly media: { name: string; data: Uint8Array }[];
  readonly notes: Set<ExportNote>;
  textWidth: number;
  textHeight: number;
};

function relation(ctx: Ctx, type: string, target: string, external = false): string {
  const found = ctx.rels.find((r) => r.type === type && r.target === target);
  if (found) return found.id;
  const id = `rId${ctx.rels.length + 1}`;
  ctx.rels.push({ id, type, target, external });
  return id;
}

/** A run of text; line breaks and tabs become their own elements. */
function run(text: string, props = ""): string {
  const parts = text.split(/(\r\n|\n|\r|\t|\u00ad|\u2011)/).map((p) =>
    p === "\t" ? "<w:tab/>" : p === "\u00ad" ? "<w:softHyphen/>" : p === "\u2011" ? "<w:noBreakHyphen/>" : p === "\n" || p === "\r" || p === "\r\n" ? "<w:br/>" : p === "" ? "" : `<w:t xml:space="preserve">${xmlSafe(p)}</w:t>`);
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}${parts.join("")}</w:r>`;
}

const paragraph = (runs: string, props = ""): string => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ""}${runs}</w:p>`;
const styled = (style: string, runs: string, props = ""): string => paragraph(runs, `<w:pStyle w:val="${style}"/>${props}`);

const DOCX_UNDERLINE = { single: "single", double: "double", dotted: "dotted", dashed: "dash", wavy: "wave" } as const;

function textRun(text: string, marks: readonly MarkV4[], ctx: Ctx, extra = ""): string {
  let style = "", b = "", i = "", caps = "", strike = "", color = "", spacing = "", u = "", shade = "", vertical = "", lang = "", href = "";
  for (const mark of marks) {
    if (mark === "bold") b = "<w:b/>";
    else if (mark === "italic") i = "<w:i/>";
    else if (mark === "underline") u = '<w:u w:val="single"/>';
    else if (typeof mark === "object" && mark.type === "underlineStyle") u = `<w:u w:val="${DOCX_UNDERLINE[mark.style]}"${mark.color ? ` w:color="${DOCUMENT_COLOR_HEX[mark.color].text.slice(1).toUpperCase()}"` : ""}/>`;
    else if (mark === "strike") strike = "<w:strike/>";
    else if (mark === "smallCaps") caps = "<w:smallCaps/>";
    else if (typeof mark === "object" && mark.type === "letterSpacing") spacing = `<w:spacing w:val="${mark.twips}"/>`;
    else if (mark === "sup" || mark === "sub") vertical = `<w:vertAlign w:val="${mark === "sup" ? "superscript" : "subscript"}"/>`;
    else if (typeof mark === "object" && mark.type === "highlight") shade = `<w:shd w:val="clear" w:color="auto" w:fill="${mark.color.slice(1).toUpperCase()}"/>`;
    else if (typeof mark === "object" && mark.type === "textColor") color = `<w:color w:val="${DOCUMENT_COLOR_HEX[mark.color].text.slice(1).toUpperCase()}"/>`;
    else if (typeof mark === "object" && mark.type === "lang") lang = `<w:lang w:val="${xmlSafe(mark.lang)}"/>`;
    else if (typeof mark === "object" && mark.type === "link" && SAFE_LINK.test(mark.href)) href = mark.href;
    // `paste` and `imported` record where text came from; they have no look in the file.
  }
  if (href) style = '<w:rStyle w:val="Hyperlink"/>';
  const out = run(text, `${style}${extra}${b}${i}${caps}${strike}${color}${spacing}${u}${shade}${vertical}${lang}`);
  return href ? `<w:hyperlink r:id="${relation(ctx, "hyperlink", href, true)}">${out}</w:hyperlink>` : out;
}

const MATH_FONT = '<w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>';

function inline(children: readonly InlineNodeV4[], ctx: Ctx, extra = ""): string {
  const cites = ctx.cite.inBlock(children);
  return children.map((c) => {
    switch (c.type) {
      case "text": return textRun(c.text, c.marks, ctx, extra);
      case "hardBreak": return "<w:r><w:br/></w:r>";
      case "inlineFormula":
        ctx.notes.add("formula-as-tex");
        return run(c.tex, MATH_FONT);
      case "footnote": {
        ctx.footnotes.push(c.content ? run(" ") + inline(c.content, { ...ctx, rels: ctx.footnoteRels }) : run(` ${c.text}`));
        return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${ctx.footnotes.length}"/></w:r>`;
      }
      case "crossReference": {
        const text = ctx.labels.references.get(c.targetId);
        if (text === undefined) ctx.notes.add("broken-reference");
        return run(text ?? t.brokenReference, extra);
      }
      case "field": {
        // Word counts these two itself; the others are what they say on the day of the export.
        const text = run(ctx.fieldText(c), extra);
        const live = c.field === "pageCount" ? "NUMPAGES" : c.field === "wordCount" ? "NUMWORDS" : null;
        return live === null ? text : `<w:fldSimple w:instr=" ${live} " w:dirty="true">${text}</w:fldSimple>`;
      }
      case "citation": {
        const text = cites.get(c) ?? null;
        if (text === null) ctx.notes.add("broken-citation");
        return run(text ?? t.brokenCitation, extra);
      }
      default: throw new Unsupported("unsupported");
    }
  }).join("");
}

/** A live `SEQ` number, with the number it has now as the shown value. */
// In an appendix the letter stands before the field, which starts anew there.
const sequence = (name: string, { letter, number, restart }: CaptionNumber): string =>
  `${letter ? run(letter) : ""}<w:fldSimple w:instr=" SEQ ${name} \\* ARABIC ${restart ? `\\r ${number} ` : ""}">${run(String(number))}</w:fldSimple>`;

function caption(name: string, number: CaptionNumber, title: string | undefined, keepNext: boolean): string {
  return styled("Caption", `${run(`${name} `)}${sequence(name, number)}${run(`.${title ? ` ${title}` : ""}`)}`, keepNext ? "<w:keepNext/>" : "");
}
const sourceOf = (source: string | undefined): string => (source ? styled("Caption", run(sourceLine(source))) : "");

/** A line around every cell, or the three a faculty asks for, as on the sheet (table-sheet.css). */
const line = (side: string): string => `<w:${side} w:val="single" w:sz="4" w:color="000000"/>`;

function table(node: TableNode, ctx: Ctx): string {
  const alignment = tableAlignment(node);
  const columns = Math.max(1, ...node.rows.map((r) => r.length));
  const tableWidth = node.widthPercent === undefined ? ctx.textWidth : Math.round(ctx.textWidth * node.widthPercent / 100);
  const widths = node.columnWidths ?? Array<number>(columns).fill(1);
  const total = widths.reduce((sum, width) => sum + width, 0);
  let edge = 0, share = 0;
  const gridWidths = node.columnWidths || node.widthPercent !== undefined
    ? widths.map((width) => {
        share += width;
        const next = Math.round(tableWidth * share / total);
        const result = next - edge;
        edge = next;
        return result;
      })
    : Array<number>(columns).fill(Math.floor(tableWidth / columns));
  const gridWidth = (from: number, span: number) => gridWidths.slice(from, from + span).reduce((sum, width) => sum + width, 0);
  const three = ctx.captions.tableLines === "three";
  // The first row is never marked: under a caption that stays with it LibreOffice can leave out the row after it. Its
  // paragraphs keep their lines together instead.
  const whole = everyRowFits(node, gridWidth, ctx.textHeight);
  // With an area merged over rows, LibreOffice can lose text for the sake of a repeated heading row.
  const repeats = node.header && !node.merges?.some((m) => m.rowSpan > 1);
  // LibreOffice may lose subsequent rows when the first body row below a
  // repeated heading exactly fills the page. Only keep its text lines together.
  const firstWhole = repeats ? 2 : 1;
  const rows = node.rows.map((row, r) => {
    let cells = "";
    for (let c = 0; c < columns;) {
      const merge = node.merges?.find((m) => r >= m.row && r < m.row + m.rowSpan && c >= m.column && c < m.column + m.columnSpan);
      const { textAlign, verticalAlign } = alignment(merge?.row ?? r, c);
      const verticalCell = verticalAlign ? `<w:vAlign w:val="${verticalAlign === "middle" ? "center" : verticalAlign}"/>` : "";
      const span = merge?.columnSpan ?? 1;
      const origin = !merge || (merge.row === r && merge.column === c);
      const fill = node.cellFills?.find((f) => f.row === r && f.column === c)?.color
        ?? (node.header && r === 0 ? node.headerFill : undefined)
        ?? (node.stripes && r % 2 === (node.header ? 0 : 1) && r > 0 ? "#f2f2f2" : undefined);
      // A covered cell is empty in a valid table; text found there is still written, never dropped.
      const text = merge ? row.slice(c, c + span).filter(Boolean).join(" ") : row[c] ?? "";
      const vertical = merge && merge.rowSpan > 1 ? `<w:vMerge w:val="${merge.row === r ? "restart" : "continue"}"/>` : "";
      // A merged heading cell carries the line in the last row it reaches.
      const underHeading = three && node.header && (merge?.row ?? r) === 0 && r === (merge ? merge.row + merge.rowSpan - 1 : 0);
      const own = cellCitationAt(node, r, c);
      const bold = node.header && r === 0 ? "<w:b/>" : "";
      const cited = own ? (text ? run(" ", bold) : "") + inline([own as InlineNodeV4], ctx, bold) : "";
      cells += `<w:tc><w:tcPr><w:tcW w:w="${gridWidth(c, span)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${vertical}${underHeading ? `<w:tcBorders>${line("bottom")}</w:tcBorders>` : ""}`
        + `${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill.slice(1).toUpperCase()}"/>` : ""}${verticalCell}</w:tcPr>`
        + `${styled("TableText", (origin || text ? run(text, bold) : "") + cited, (whole && r < firstWhole ? "<w:keepLines/>" : "") + (textAlign ? `<w:jc w:val="${textAlign}"/>` : ""))}</w:tc>`;
      c += span;
    }
    const minHeight = node.rowHeights?.[r] ?? 0;
    const props = (whole && r >= firstWhole ? "<w:cantSplit/>" : "")
      + (minHeight > 0 ? `<w:trHeight w:val="${minHeight * 20}" w:hRule="atLeast"/>` : "") + (repeats && r === 0 ? "<w:tblHeader/>" : "");
    return `<w:tr>${props ? `<w:trPr>${props}</w:trPr>` : ""}${cells}</w:tr>`;
  }).join("");
  const borders = (three ? ["top", "bottom"] : ["top", "left", "bottom", "right", "insideH", "insideV"]).map(line).join("");
  const grid = gridWidths.map((width) => `<w:gridCol w:w="${width}"/>`).join("");
  // Widths the student set stay as set, as on the printed page; without this Word refits the columns to their text.
  const fixed = node.columnWidths || node.widthPercent !== undefined ? '<w:tblLayout w:type="fixed"/>' : "";
  const below = ctx.captions.table === "below";
  const title = caption(t.table, ctx.labels.captions.get(node.id)!, node.title, !below);
  return `${below ? "" : title}<w:tbl><w:tblPr><w:tblW w:w="${gridWidth(0, columns)}" w:type="dxa"/>${node.align ? `<w:jc w:val="${node.align}"/>` : ""}<w:tblBorders>${borders}</w:tblBorders>${fixed}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rows}</w:tbl>${below ? title : ""}${sourceOf(node.source)}`;
}

function image(node: ImageNode, ctx: Ctx): string {
  const number = ctx.labels.captions.get(node.id)!;
  // Names and ids in the file: never repeated, unlike the number of an appendix.
  const own = number.ordinal;
  let picture = "";
  // An image block without an attachment holds no picture yet: only its caption is there to write.
  if (node.attachmentId !== undefined) {
    const file = ctx.images.get(node.attachmentId);
    if (!file || !(file.pixelWidth > 0) || !(file.pixelHeight > 0)) throw new Unsupported("image");
    const name = `slika-${own}.${file.mediaType === "image/png" ? "png" : "jpg"}`;
    ctx.media.push({ name: `word/media/${name}`, data: file.bytes });
    const id = relation(ctx, "image", `media/${name}`);
    const crop = node.crop ?? { top: 0, left: 0, right: 0, bottom: 0 };
    const cx = Math.round((ctx.textWidth * EMU_PER_TWIP * node.widthPercent) / 100);
    const cy = Math.round((cx * file.pixelHeight * (100 - crop.top - crop.bottom)) / (file.pixelWidth * (100 - crop.left - crop.right)));
    const src = node.crop ? `<a:srcRect l="${crop.left * 1000}" t="${crop.top * 1000}" r="${crop.right * 1000}" b="${crop.bottom * 1000}"/>` : "";
    const alt = xmlSafe(node.alt ?? node.title ?? "");
    picture = paragraph(
      `<w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${own}" name="${t.figure} ${own}" descr="${alt}"/>`
      + `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${own}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>`
      + `<pic:blipFill><a:blip r:embed="${id}"/>${src}<a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
      + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,
      `<w:keepNext/><w:jc w:val="${node.align}"/>`,
    );
  }
  const above = ctx.captions.figure === "above";
  // A further picture of a group has no number of its own: a field would count it as the next figure.
  const title = !number.joins ? caption(t.figure, number, node.title, above)
    : node.title ? styled("Caption", run(node.title), above ? "<w:keepNext/>" : "") : "";
  return `${above ? title + picture : picture + title}${sourceOf(node.source)}`;
}

function block(node: DocumentNodeV4, place: ListPlace, numId: number, ctx: Ctx): string {
  switch (node.type) {
    case "heading": {
      const number = ctx.labels.headings.get(node.id);
      return styled(`Heading${node.level}`, `${number ? run(`${number}. `) : ""}${inline(node.children, ctx)}`);
    }
    case "paragraph": {
      const align = node.align ? `<w:jc w:val="${node.align === "justify" ? "both" : node.align}"/>` : "";
      const indent = node.indent ? `<w:ind w:left="${node.indent * INDENT_STEP_TWIPS}"/>` : "";
      const definition = (node as { definition?: unknown }).definition;
      if (definition !== "term" && definition !== "description") return paragraph(inline(node.children, ctx), `${indent}${align}`);
      // The two styles of the server's export; a direct indent would replace the style's, so the two are added up.
      const inset = definition === "description" && node.indent
        ? `<w:ind w:left="${(node.indent + 2) * INDENT_STEP_TWIPS}"/>` : indent;
      return styled(definition === "term" ? "DefinitionTerm" : "DefinitionDescription", inline(node.children, ctx), `${inset}${align}`);
    }
    case "quote": return styled("Quote", inline(node.children, ctx));
    case "bulletItem":
    case "orderedItem":
      return styled("ListParagraph", inline(node.children, ctx), `<w:numPr><w:ilvl w:val="${place!.level}"/><w:numId w:val="${numId}"/></w:numPr>`);
    case "formula":
      ctx.notes.add("formula-as-tex");
      return paragraph(`${run(node.tex, MATH_FONT)}${run(`\t(${ctx.labels.numbers.get(node.id)})`)}`, '<w:jc w:val="center"/>');
    case "codeBlock": {
      const code = node.children.map((c) => c.text).join("");
      return `${caption(t.listing, ctx.labels.captions.get(node.id)!, node.caption, true)}${styled("Code", run(code))}`;
    }
    // Unnumbered, as on the sheet, and the source as it was written.
    case "music": return `${node.caption ? styled("Caption", run(node.caption), "<w:keepNext/>") : ""}${styled("Code", run(node.source))}`;
    case "box": {
      const number = ctx.labels.numbers.get(node.id);
      const name = node.kind === "proof" ? `${t.proof}. ` : `${t.boxes[node.kind]} ${number}. `;
      const border = ["top", "left", "bottom", "right"].map((side) => `<w:${side} w:val="single" w:sz="6" w:space="4" w:color="000000"/>`).join("");
      return node.children.map((p, i) => paragraph(`${i === 0 ? run(name, "<w:b/>") : ""}${inline(p.children, ctx)}`, `<w:pBdr>${border}</w:pBdr>`)).join("");
    }
    case "pageBreak": return paragraph('<w:r><w:br w:type="page"/></w:r>');
    case "horizontalRule": return paragraph("", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>');
    case "table": return table(node, ctx);
    case "image": return image(node, ctx);
    default: throw new Unsupported("unsupported");
  }
}

function titleLine(line: TitleLine, newGroup: boolean): string {
  const s = line.style ?? {};
  const size = (s.sizePt ?? (line.role === "title" ? 16 : 14)) * 2;
  const font = s.font ? `<w:rFonts w:ascii="${xmlSafe(s.font)}" w:hAnsi="${xmlSafe(s.font)}"/>` : "";
  const bold = s.bold ?? (!line.style && line.role === "title");
  const props = `${font}${bold ? "<w:b/>" : ""}${s.italic ? "<w:i/>" : ""}${s.uppercase ? "<w:caps/>" : ""}<w:sz w:val="${size}"/>`;
  return styled("TitlePage", run(line.text, props), `<w:spacing w:before="${newGroup ? 1440 : 0}"/><w:jc w:val="${s.align ?? "center"}"/>`);
}

/** Lekta's title page lines; a new group (or, without a template, the title and what follows it) stands apart. */
function titleBlocks(model: TitlePageModel): string {
  return model.lines.map((line, i) => {
    const before = model.lines[i - 1];
    const apart = before !== undefined && (line.group !== undefined
      ? line.group !== before.group
      : ["author", "title", "mentor", "placeyear"].includes(line.role));
    return titleLine(line, apart);
  }).join("") + paragraph('<w:r><w:br w:type="page"/></w:r>');
}

/** numId 1 is the bullets; every restart of a numbered list is one more number with its own starts. */
function numberLists(places: readonly ListPlace[]) {
  const starts: number[][] = [];
  const explicit: NonNullable<ListPlace>[] = [];
  let resume = false;
  const used = LIST_LEVELS.map(() => 0);
  const counts = LIST_LEVELS.map(() => 0);
  const ids = places.map((place) => {
    if (!place) { counts.fill(0); return 0; }
    counts.fill(0, place.level + 1);
    counts[place.level] = place.number;
    // A one-item override must not alter an adjacent item's default style.
    if (place.marker) {
      resume = true;
      return -explicit.push(place);
    }
    if (!place.ordered) return 1;
    const current = starts.at(-1);
    const next = used[place.level] ? used[place.level]! + 1 : current?.[place.level];
    if (resume || place.restart || next !== place.number) {
      resume = false;
      starts.push(counts.map((n, level) => (level === place.level ? place.number : n % MAX_LIST_START + 1)));
      used.fill(0);
    }
    used[place.level] = place.number;
    used.fill(0, place.level + 1);
    return starts.length + 1;
  });
  return { ids: ids.map(id => id < 0 ? starts.length + 1 - id : id), starts, explicit };
}

function numberingXml({ starts, explicit }: ReturnType<typeof numberLists>): string {
  const level = (i: number, format: string, text: string, first = 1) =>
    `<w:lvl w:ilvl="${i}"><w:start w:val="${first}"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/><w:pPr><w:ind w:left="${LIST_BASE_TWIPS + INDENT_STEP_TWIPS * i}" w:hanging="${LIST_HANG_TWIPS}"/></w:pPr></w:lvl>`;
  const bullets = LIST_LEVELS.map((i) => level(i, "bullet", ["•", "◦", "▪"][i % 3]!)).join("");
  const decimals = LIST_LEVELS.map((i) => level(i, ["decimal", "lowerLetter", "lowerRoman"][i % 3]!, `%${i + 1}${i % 3 === 1 ? ")" : "."}`)).join("");
  const nums = starts.map((from, i) =>
    `<w:num w:numId="${i + 2}"><w:abstractNumId w:val="1"/>${LIST_LEVELS.map((l) => `<w:lvlOverride w:ilvl="${l}"><w:startOverride w:val="${from[l]}"/></w:lvlOverride>`).join("")}</w:num>`).join("");
  const marked = explicit.map((item, index) => {
    const n = item.format?.endsWith("Letter") ? letterPosition(item.number) : item.ordered ? item.number : 1;
    return `<w:num w:numId="${starts.length + 2 + index}"><w:abstractNumId w:val="${item.ordered ? 1 : 0}"/>`
      + `<w:lvlOverride w:ilvl="${item.level}"><w:startOverride w:val="${n}"/>`
      + `${level(item.level, item.format!, xmlSafe(item.text!), n)}</w:lvlOverride></w:num>`;
  }).join("");
  return `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0">${bullets}</w:abstractNum><w:abstractNum w:abstractNumId="1">${decimals}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>${nums}${marked}</w:numbering>`;
}

function stylesXml(): string {
  const style = (id: string, name: string, p = "", r = "", type = "paragraph") =>
    `<w:style w:type="${type}" w:styleId="${id}"><w:name w:val="${name}"/>${type === "paragraph" && id !== "Normal" ? '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>' : ""}<w:qFormat/>${p ? `<w:pPr>${p}</w:pPr>` : ""}${r ? `<w:rPr>${r}</w:rPr>` : ""}</w:style>`;
  const heading = (n: number, size: number) =>
    style(`Heading${n}`, `heading ${n}`, `<w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="${n - 1}"/>`, `<w:b/><w:sz w:val="${size}"/>`);
  const single = '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>';
  return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:lang w:val="hr-HR"/></w:rPr></w:rPrDefault></w:docDefaults>`
    + style("Normal", "Normal", '<w:spacing w:after="120" w:line="360" w:lineRule="auto"/>')
    + heading(1, 32) + heading(2, 28) + heading(3, 24)
    + style("Quote", "Quote", '<w:ind w:left="709" w:right="709"/>')
    + style("ListParagraph", "List Paragraph")
    + style("DefinitionTerm", "Definition Term", "<w:keepNext/>", "<w:b/>")
    + style("DefinitionDescription", "Definition Description", `<w:ind w:left="${2 * INDENT_STEP_TWIPS}"/>`)
    + style("Caption", "caption", single, '<w:sz w:val="20"/>')
    + style("TableText", "Table Text", single)
    + style("Code", "Code", single, '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="20"/>')
    + style("TitlePage", "Title Page", single)
    + style("Bibliography", "Bibliography", '<w:ind w:left="709" w:hanging="709"/>')
    + style("FootnoteText", "footnote text", single, '<w:sz w:val="20"/>')
    + style("FootnoteReference", "footnote reference", "", '<w:vertAlign w:val="superscript"/>', "character")
    + style("Hyperlink", "Hyperlink", "", '<w:u w:val="single"/>', "character")
    + "</w:styles>";
}

function footnotesXml(footnotes: readonly string[]): string {
  const separator = (id: number, kind: string) => `<w:footnote w:type="${kind}" w:id="${id}"><w:p><w:r><w:${kind}/></w:r></w:p></w:footnote>`;
  const notes = footnotes.map((text, i) =>
    `<w:footnote w:id="${i + 1}">${styled("FootnoteText", `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>${text}`)}</w:footnote>`).join("");
  return `${HEAD}<w:footnotes ${NS}>${separator(-1, "separator")}${separator(0, "continuationSeparator")}${notes}</w:footnotes>`;
}

export async function buildDocx(input: DocxInput): Promise<DocxResult> {
  const { doc, citations, titlePage } = input;
  const margins = input.marginsCm ?? DEFAULT_MARGINS;
  const ctx: Ctx = {
    labels: labelsOf(doc), cite: citer(doc, citations), fieldText: fieldTexts({ nodes: nodesOf(doc) }, new Date()), images: input.images ?? new Map(),
    footnotes: [], rels: [], footnoteRels: [], media: [], notes: new Set(), textWidth: 0, textHeight: 0, captions: input.captions ?? USUAL_CAPTIONS,
  };
  for (const type of ["styles", "numbering", "footnotes"] as const) relation(ctx, type, `${type}.xml`);
  const footer = relation(ctx, "footer", "footer1.xml");

  const sectionProps = (landscape: boolean, first: boolean): string => {
    const size = landscape ? `w:w="${PAGE.height}" w:h="${PAGE.width}" w:orient="landscape"` : `w:w="${PAGE.width}" w:h="${PAGE.height}"`;
    const pageMargins = (["top", "right", "bottom", "left"] as const).map((side) => `w:${side}="${twips(margins[side])}"`).join(" ");
    // The title page carries no page number.
    return `<w:sectPr><w:footerReference w:type="default" r:id="${footer}"/><w:pgSz ${size}/><w:pgMar ${pageMargins} w:header="708" w:footer="708" w:gutter="0"/>${first && titlePage ? "<w:titlePg/>" : ""}</w:sectPr>`;
  };
  const widthOf = (landscape: boolean) => (landscape ? PAGE.height : PAGE.width) - twips(margins.left) - twips(margins.right);

  let body = titlePage ? titleBlocks(titlePage) : "";
  let landscape = false;
  let sections = 0;
  const turn = (to: boolean) => {
    if (to === landscape) return;
    // A landscape table or picture stands in its own section; the break closes the one before it.
    if (body !== "") { body += paragraph("", sectionProps(landscape, sections === 0)); sections += 1; }
    landscape = to;
  };
  const places = listPlaces(doc);
  const lists = numberLists(places);
  let literature: string[];
  try {
    nodesOf(doc).forEach((node, i) => {
      turn((node.type === "table" || node.type === "image") && node.landscape);
      ctx.textWidth = widthOf(landscape);
      ctx.textHeight = (landscape ? PAGE.width : PAGE.height) - twips(margins.top) - twips(margins.bottom);
      body += block(node, places[i]!, lists.ids[i]!, ctx);
    });
    literature = ctx.cite.entries();
  } catch (error) {
    // The citation formatter refuses a source it cannot write.
    return { ok: false, reason: error instanceof Unsupported ? error.reason : "source" };
  }
  if (literature.length > 0) {
    turn(false);
    body += (endsWithLiterature(doc) ? "" : styled("Heading1", run(t.bibliography))) + literature.map((entry) => styled("Bibliography", run(entry))).join("");
  }

  const text = new TextEncoder();
  const part = (name: string, xml: string) => ({ name, data: text.encode(xml) });
  const word = "application/vnd.openxmlformats-officedocument.wordprocessingml.";
  const overrides = [["document", "document.main"], ["styles", "styles"], ["numbering", "numbering"], ["footnotes", "footnotes"], ["footer1", "footer"]]
    .map(([name, type]) => `<Override PartName="/word/${name}.xml" ContentType="${word}${type}+xml"/>`).join("");
  const relations = (list: readonly string[]) => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.join("")}</Relationships>`;
  const relationXml = (r: Relation) => `<Relationship Id="${r.id}" Type="${REL}${r.type}" Target="${xmlSafe(r.target)}"${r.external ? ' TargetMode="External"' : ""}/>`;
  const bytes = await writeZip([
    part("[Content_Types].xml", `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/>${overrides}</Types>`),
    part("_rels/.rels", relations([`<Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/>`])),
    part("word/document.xml", `${HEAD}<w:document ${NS}><w:body>${body}${sectionProps(landscape, sections === 0)}</w:body></w:document>`),
    part("word/_rels/document.xml.rels", relations(ctx.rels.map(relationXml))),
    ...(ctx.footnoteRels.length > 0 ? [part("word/_rels/footnotes.xml.rels", relations(ctx.footnoteRels.map(relationXml)))] : []),
    part("word/styles.xml", stylesXml()),
    part("word/numbering.xml", numberingXml(lists)),
    part("word/footnotes.xml", footnotesXml(ctx.footnotes)),
    part("word/footer1.xml", `${HEAD}<w:ftr ${NS}>${paragraph(`<w:fldSimple w:instr=" PAGE ">${run("1")}</w:fldSimple>`, '<w:jc w:val="center"/>')}</w:ftr>`),
    ...ctx.media,
  ]);
  return { ok: true, bytes, notes: [...ctx.notes].sort() };
}
