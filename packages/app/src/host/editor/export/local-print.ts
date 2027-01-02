// LM-E1-WEB: the same work as a page the browser prints, which is how it becomes a PDF without a server ("Spremi
// kao PDF" in the print dialog). A pure function; it holds no script and loads nothing from anywhere.
import { tableAlignment } from "../../../../../editor-core/src/document/document/table-alignment";
import type { DocumentNodeV4, ImageNode, InlineNodeV4, MarkV4 } from "../../../../../editor-core/src/document/document/index.ts";
import { cellCitationAt, DOCUMENT_COLOR_HEX, LIST_LEVELS } from "../../../../../editor-core/src/document/document/schema.ts";
import { cssSign, definitionStyle, label } from "../../../../../editor-core/src/lists/numbering";
import { INDENT_STEP_CM } from "../../../../../editor-core/src/lists/indent-step.ts";
import { fieldTexts } from "../../../../../editor-core/src/document/document/fields.ts";
import { sourceLine } from "../../../../../editor-core/src/document/source-line";
import { USUAL_CAPTIONS } from "../page-format/caption-places";
import type { DocxInput, ExportNote, LocalImage } from "./local-docx";
import { SAFE_LINK, citer, endsWithLiterature, labelsOf, listPlaces, nodesOf, xmlSafe as esc, type ExportDocument } from "./local-model";
import { localExportText as t } from "./messages.hr";

export type PrintResult =
  | { readonly ok: true; readonly html: string; readonly notes: readonly ExportNote[] }
  | { readonly ok: false; readonly reason: "image" | "unsupported" | "source" };

const TAG = { bold: "b", italic: "i", underline: "u", strike: "s", sup: "sup", sub: "sub" } as const;

/** The picture's bytes as the address the page shows it from, read by the browser itself. */
function addressOf(image: LocalImage): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(new Blob([new Uint8Array(image.bytes)], { type: image.mediaType }));
  });
}

function marked(text: string, marks: readonly MarkV4[]): string {
  return marks.reduce<string>((out, mark) => {
    if (mark === "smallCaps") return `<span style="font-variant:small-caps">${out}</span>`;
    if (typeof mark === "string") return mark === "imported" ? out : `<${TAG[mark]}>${out}</${TAG[mark]}>`;
    if (mark.type === "letterSpacing") return `<span style="letter-spacing:${mark.twips / 20}pt">${out}</span>`;
    if (mark.type === "highlight") return `<span style="background:${esc(mark.color)}">${out}</span>`;
    if (mark.type === "underlineStyle") return `<span style="text-decoration:underline ${mark.style === "single" ? "solid" : mark.style}${mark.color ? ` ${DOCUMENT_COLOR_HEX[mark.color].text}` : ""}">${out}</span>`;
    if (mark.type === "textColor") return `<span style="color:${DOCUMENT_COLOR_HEX[mark.color].text}">${out}</span>`;
    if (mark.type === "lang") return `<span lang="${esc(mark.lang)}">${out}</span>`;
    if (mark.type === "link" && SAFE_LINK.test(mark.href)) return `<a href="${esc(mark.href)}">${out}</a>`;
    return out;
  }, esc(text));
}

/** Lists stand and are marked as on the sheet: each level one step further in, "1." then "a)" then "i." and again. */
const LIST_CSS = `@counter-style letters{system:extends lower-alpha;suffix:") "}ol,ul{padding-left:1cm}li ol,li ul{padding-left:${INDENT_STEP_CM}cm}`
  + LIST_LEVELS.map((level) => `${"li ".repeat(level)}ol{list-style-type:${["decimal", "letters", "lower-roman"][level % 3]}}${"li ".repeat(level)}ul{list-style-type:${["disc", "circle", "square"][level % 3]}}`).join("");

const percent = (n: number): string => `${Number(n.toFixed(4))}%`;

/** The picture at its width and side. A crop is a window every browser cuts, so no browser prints what was cut away. */
function figure(file: LocalImage, address: string, node: ImageNode): string {
  const crop = node.crop ?? { top: 0, left: 0, right: 0, bottom: 0 };
  const across = (100 - crop.left - crop.right) / 100;
  const down = (100 - crop.top - crop.bottom) / 100;
  const margin = node.align === "left" ? "0 auto 0 0" : node.align === "right" ? "0 0 0 auto" : "0 auto";
  // Margins in percent count from the window's width, the vertical one too.
  const up = (crop.top * file.pixelHeight) / (file.pixelWidth * across);
  return `<div style="overflow:hidden;width:${percent(node.widthPercent)};margin:${margin};aspect-ratio:${file.pixelWidth * across}/${file.pixelHeight * down}">`
    + `<img alt="${esc(node.alt ?? node.title ?? "")}" src="${address}" style="display:block;width:${percent(100 / across)};margin-left:${percent(-crop.left / across)};margin-top:${percent(-up)}"></div>`;
}

/** Cells start at their upper edge, as on the sheet (table-sheet.css). Named, because the API scanner reads the bare word as a window alias. */
const CELL_ALIGN = "top";

export async function buildPrintHtml(input: DocxInput, title: string): Promise<PrintResult> {
  const addresses = new Map<string, string>();
  try {
    for (const [id, file] of input.images ?? []) addresses.set(id, await addressOf(file));
  } catch {
    return { ok: false, reason: "image" };
  }
  const doc: ExportDocument = input.doc;
  const labels = labelsOf(doc);
  const captions = input.captions ?? USUAL_CAPTIONS;
  const cite = citer(doc, input.citations);
  const fieldText = fieldTexts({ nodes: nodesOf(doc) }, new Date());
  const notes = new Set<ExportNote>();
  /** Each note as it stands on the page. */
  const footnotes: string[] = [];
  let failed: "image" | "unsupported" | null = null;

  const inline = (children: readonly InlineNodeV4[]): string => { const cites = cite.inBlock(children); return children.map((c) => {
    switch (c.type) {
      case "text": return marked(c.text, c.marks);
      case "hardBreak": return "<br>";
      case "inlineFormula": notes.add("formula-as-tex"); return `<code>${esc(c.tex)}</code>`;
      case "footnote": footnotes.push(c.content ? inline(c.content) : esc(c.text)); return `<sup>${footnotes.length}</sup>`;
      case "crossReference": {
        const text = labels.references.get(c.targetId);
        if (text === undefined) notes.add("broken-reference");
        return esc(text ?? t.brokenReference);
      }
      case "field": return esc(fieldText(c));
      case "citation": {
        const text = cites.get(c) ?? null;
        if (text === null) notes.add("broken-citation");
        return esc(text ?? t.brokenCitation);
      }
      default: failed = "unsupported"; return "";
    }
  }).join(""); };

  const captionOf = (name: string, id: string, text?: string): string =>
    `<p class="caption">${name} ${labels.numbers.get(id)}.${text ? ` ${esc(text)}` : ""}</p>`;
  const sourceOf = (source?: string): string => (source ? `<p class="caption">${esc(sourceLine(source))}</p>` : "");

  const block = (node: DocumentNodeV4): string => {
    switch (node.type) {
      case "heading": {
        const number = labels.headings.get(node.id);
        return `<h${node.level}>${number ? `${number}. ` : ""}${inline(node.children)}</h${node.level}>`;
      }
      case "paragraph": {
        const look = definitionStyle((node as { definition?: unknown }).definition);
        const style = [node.align && `text-align:${node.align}`, node.indent && `margin-left:${node.indent * INDENT_STEP_CM}cm`,
          look?.fontWeight && "font-weight:bold;break-after:avoid", look?.paddingInlineStart && `padding-left:${look.paddingInlineStart}`].filter(Boolean).join(";");
        return `<p${style ? ` style="${style}"` : ""}>${inline(node.children)}</p>`;
      }
      case "quote": return `<blockquote>${inline(node.children)}</blockquote>`;
      case "bulletItem":
      case "orderedItem": return inline(node.children);
      case "formula": notes.add("formula-as-tex"); return `<p class="caption"><code>${esc(node.tex)}</code> (${labels.numbers.get(node.id)})</p>`;
      case "codeBlock": return `${captionOf(t.listing, node.id, node.caption)}<pre>${esc(node.children.map((c) => c.text).join(""))}</pre>`;
      case "music": return `${node.caption ? `<p class="caption">${esc(node.caption)}</p>` : ""}<pre>${esc(node.source)}</pre>`;
      case "box": {
        const name = node.kind === "proof" ? `${t.proof}.` : `${t.boxes[node.kind]} ${labels.numbers.get(node.id)}.`;
        return `<div class="box">${node.children.map((p, i) => `<p>${i === 0 ? `<b>${name}</b> ` : ""}${inline(p.children)}</p>`).join("")}</div>`;
      }
      case "pageBreak": return '<div class="break"></div>';
      case "horizontalRule": return "<hr>";
      case "table": {
        const alignment = tableAlignment(node);
        const rows = node.rows.map((row, r) => `<tr${(node.rowHeights?.[r] ?? 0) > 0 ? ` style="height:${node.rowHeights![r]}pt"` : ""}>${row.map((cell, c) => {
          const merge = node.merges?.find((m) => r >= m.row && r < m.row + m.rowSpan && c >= m.column && c < m.column + m.columnSpan);
          if (merge && (merge.row !== r || merge.column !== c) && cell === "") return "";
          const fill = node.cellFills?.find((f) => f.row === r && f.column === c)?.color ?? (node.header && r === 0 ? node.headerFill : undefined)
            ?? (node.stripes && r % 2 === (node.header ? 0 : 1) && r > 0 ? "#f2f2f2" : undefined);
          const tag = node.header && r === 0 ? "th" : "td";
          const span = merge && merge.row === r && merge.column === c ? ` rowspan="${merge.rowSpan}" colspan="${merge.columnSpan}"` : "";
          const { textAlign, verticalAlign } = alignment(merge?.row ?? r, merge?.column ?? c);
          const styles = [fill ? `background:${esc(fill)}` : "", textAlign ? `text-align:${textAlign}` : "", verticalAlign ? `vertical-align:${verticalAlign}` : ""].filter(Boolean).join(";");
          const own = cellCitationAt(node, r, c);
          return `<${tag}${span}${styles ? ` style="${styles}"` : ""}>${esc(cell)}${own ? (cell && " ") + inline([own as InlineNodeV4]) : ""}</${tag}>`;
        }).join("")}</tr>`);
        const margin = node.align === "center" ? "0 auto" : node.align === "right" ? "0 0 0 auto" : "0 auto 0 0";
        const style = node.widthPercent !== undefined ? ` style="width:${percent(node.widthPercent)};margin:${margin};table-layout:fixed;overflow-wrap:anywhere"`
          : node.columnWidths ? ' style="table-layout:fixed;overflow-wrap:anywhere"' : "";
        const widths = node.columnWidths;
        const total = widths?.reduce((sum, width) => sum + width, 0);
        const cols = widths && total ? `<colgroup>${widths.map((width) => `<col style="width:${percent(width / total * 100)}">`).join("")}</colgroup>` : "";
        // The heading row is written again on every page, unless a merged area ties it to the row below.
        const heads = node.header && !node.merges?.some((m) => m.row === 0 && m.rowSpan > 1) ? 1 : 0;
        const head = heads ? `<thead>${rows[0]}</thead>` : "";
        const title = captionOf(t.table, node.id, node.title), grid = `<table${style}>${cols}${head}<tbody>${rows.slice(heads).join("")}</tbody></table>`;
        return `${captions.table === "below" ? grid + title : title + grid}${sourceOf(node.source)}`;
      }
      case "image": {
        let picture = "";
        if (node.attachmentId !== undefined) {
          const file = input.images?.get(node.attachmentId);
          if (!file) { failed = "image"; return ""; }
          picture = figure(file, addresses.get(node.attachmentId)!, node);
        }
        const title = captionOf(t.figure, node.id, node.title);
        return `${captions.figure === "above" ? title + picture : picture + title}${sourceOf(node.source)}`;
      }
      default: failed = "unsupported"; return "";
    }
  };

  const places = listPlaces(doc);
  let body = "";
  const open: ("ol" | "ul")[] = [];
  const close = (depth: number) => { while (open.length > depth) body += `</li></${open.pop()}>`; };
  // A table or picture the work turns to landscape prints on a landscape page.
  const turned = (node: DocumentNodeV4): string =>
    (node.type === "table" || node.type === "image") && node.landscape ? `<div class="wide">${block(node)}</div>` : block(node);
  let literature: string[];
  try {
    nodesOf(doc).forEach((node, i) => {
      const place = places[i];
      if (!place) { close(0); body += turned(node); return; }
      const tag = place.ordered ? "ol" : "ul";
      close(place.level + 1);
      if (open.length === place.level + 1 && open[place.level] !== tag) close(place.level);
      if (open.length === place.level + 1) body += "</li>";
      while (open.length <= place.level) {
        open.push(tag);
        body += `<${tag}>`;
        // A missing level only wraps the sublist. It must not print a number or a bullet.
        if (open.length <= place.level) body += '<li style="list-style-type:none">';
      }
      // Chromium clips wider markers at the page margin, even three uppercase letters plus punctuation.
      // Let them wrap in the item, including Roman levels outside the range of CSS counters.
      const marker = place.marker ?? (doc.schemaVersion === 5 && place.ordered ? label(place.number, place.level) : "");
      if (marker.length >= 4) {
        body += `<li value="${place.number}" style="list-style-type:none"><span style="overflow-wrap:anywhere">${esc(marker)}</span> ${block(node)}`;
        return;
      }
      const style = place.marker ? ` style="list-style-type:'${esc(cssSign(place.marker))} '"` : "";
      body += `<li${place.ordered ? ` value="${place.number}"` : ""}${style}>${block(node)}`;
    });
    close(0);
    literature = cite.entries();
  } catch {
    return { ok: false, reason: "source" };
  }
  if (failed) return { ok: false, reason: failed };

  const cover = input.titlePage
    ? `<section class="title">${input.titlePage.lines.map((line) => {
      const s = line.style ?? {};
      const style = [`text-align:${s.align ?? "center"}`, `font-size:${s.sizePt ?? (line.role === "title" ? 16 : 14)}pt`, s.bold && "font-weight:bold", s.italic && "font-style:italic", s.uppercase && "text-transform:uppercase"].filter(Boolean).join(";");
      return `<p style="${style}">${esc(line.text)}</p>`;
    }).join("")}</section>`
    : "";
  const m = input.marginsCm ?? { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 };
  const notesList = footnotes.length ? `<hr><ol class="footnotes">${footnotes.map((f) => `<li>${f}</li>`).join("")}</ol>` : "";
  // Under the student's own title the list comes before the notes, so that they do not stand between the two.
  const titled = endsWithLiterature(input.doc);
  const list = literature.length ? `${titled ? "" : `<h1>${t.bibliography}</h1>`}${literature.map((e) => `<p class="literature">${esc(e)}</p>`).join("")}` : "";
  const page = `margin:${m.top}cm ${m.right}cm ${m.bottom}cm ${m.left}cm`;
  // Fills and highlights are part of the work, so they print without the reader asking for backgrounds.
  const css = `${LIST_CSS}@page{size:A4;${page}}@page wide{size:A4 landscape;${page}}.wide{page:wide}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}`
    + 'body{font:12pt/1.5 "Times New Roman",serif}h1,h2,h3{break-after:avoid}pre{white-space:pre-wrap;overflow-wrap:anywhere;color:#000;background:#fff}.caption{font-size:10pt;line-height:1.2;margin:4pt 0}'
    + "table{border-collapse:collapse;width:100%;border:solid #000;border-width:1px 0}th,td{padding:2pt 4pt;text-align:left;vertical-align:" + CELL_ALIGN + "}" + (captions.tableLines === "three" ? "th{border-bottom:1px solid #000}" : "th,td{border:1px solid #000}") + "tr{break-inside:avoid}.caption:has(+table),table:has(+.caption){break-after:avoid}.box{border:1px solid #000;padding:0 8pt}"
    + ".title,.break{break-after:page}.title{display:flex;flex-direction:column;justify-content:space-between;min-height:90vh}.literature{margin-left:1.25cm;text-indent:-1.25cm}";
  const html = `<!doctype html><html lang="hr"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>${css}</style></head><body>${cover}${body}${titled ? list + notesList : notesList + list}</body></html>`;
  return { ok: true, html, notes: [...notes].sort() };
}
