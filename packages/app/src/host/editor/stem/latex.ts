// WEB-2134: the work as a LaTeX file (stem.js `buildTex`, "Izvoz u LaTeX"). A pure function of the canonical
// document v4 or v5 and the institution's citation style; the same document always gives the same bytes. A picture is
// an \includegraphics of a file the package holds (`opts.images`); without its file a note stands in its place.
import { breakAsText } from "@/domain/document";
import type {
  CanonicalDocumentV4, CanonicalDocumentV5, DocumentNodeV4, DocumentSource, InlineNodeV4, MarkV4, TextNodeV4,
} from "../../../../../editor-core/src/document/document/index.ts";

import { fieldTexts } from "../../../../../editor-core/src/document/document/fields.ts";
import { cellCitationAt, citedSourcesOf, type CitationNodeV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import { withFootnoteContent } from "../../../../../editor-core/src/document/citation/footnote-words.ts";
import { sourceLine } from "../../../../../editor-core/src/document/source-line.ts";
import { isSubNumbered } from "../formula/align.ts";
import { citationKeys } from "../bibliography/student/export-refs.ts";
import { normalizeUnits, isMultiline } from "../formula/units.ts";
import { blockCitations, withVia } from "../sources-mention/citation-text";
import { stemHr as m } from "./messages.hr";
import type { CodeLanguage } from "../code-block/highlight";

/**
 * How the institution's citation style writes a source. The caller gives it (the editor shell holds the style),
 * so this module never reads a style of its own; `order` sorts and gives year suffixes to the cited sources.
 */
export type TexCitations = {
  readonly inText: (source: DocumentSource, locator?: string) => string;
  readonly entry: (source: DocumentSource) => string;
  readonly order: (sources: readonly DocumentSource[]) => readonly DocumentSource[];
  /**
   * Where no publication style applies (an added source type, an incomplete or extended record): the finished words of a
   * whole citation, with its locator, "via" and every source it names; null when the text has none for it.
   */
  readonly words?: (citation: Extract<InlineNodeV4, { type: "citation" }>) => string | null;
};

/** A picture of the work that is in the package: its path inside it (`slike/slika-1.png`). Keyed by attachment id. */
export type TexImages = ReadonlyMap<string, { readonly path: string }>;

/** The language a work is written in (the server's work language). */
export type TexLanguage = "hr" | "en";

export type TexPage = {
  readonly margins: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  readonly size: number;
  readonly spacing: number;
};

const DEFAULT_PAGE: TexPage = { margins: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 }, size: 12, spacing: 1.5 };
const SPACING = new Map([[1, "\\singlespacing"], [1.5, "\\onehalfspacing"], [2, "\\doublespacing"]]);

/** The label of a checklist item (v5 §2.20), from amssymb: whether it is ticked belongs to the work, not to its look. */
const checkbox = (checked?: boolean): string => (checked === undefined ? "" : `[$\\${checked ? "boxtimes" : "square"}$]`);

/** `margin=` when all four sides are the same, else each side by name. */
function geometry(m: TexPage["margins"]): string {
  const same = m.top === m.right && m.top === m.bottom && m.top === m.left;
  return same ? `margin=${m.top}cm` : `top=${m.top}cm,right=${m.right}cm,bottom=${m.bottom}cm,left=${m.left}cm`;
}

export type TexOptions = {
  readonly title: string;
  /** The work's language, babel's main language; Croatian when not given. */
  readonly language?: TexLanguage;
  readonly citations: TexCitations;
  /** The pictures the package holds; an image not in it keeps the note in its place. */
  readonly images?: TexImages;
  /** The faculty's rules ask for Times New Roman; the text is then set in the Times of pdfLaTeX. */
  readonly times?: boolean;
  /** The page the faculty's rules state; without it, margins of 2.5 cm, 12 pt and spacing 1.5. */
  readonly page?: TexPage;
};

const SPECIAL: Record<string, string> = { "\\": "\\textbackslash{}", "&": "\\&", "%": "\\%", "$": "\\$", "#": "\\#", _: "\\_", "{": "\\{", "}": "\\}", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}",
  "\u00ad": "\\-", "\u2011": "\\mbox{-}" };
export const texEscape = (s: string): string => s.replace(/[\\&%$#_{}~^\u00ad\u2011]/g, (c) => SPECIAL[c]!);
const hrefEscape = (s: string): string => s.replace(/[%#\\{}]/g, (c) => `\\${c}`);

// babel's option names for the languages a `lang` mark may name; a code not listed here stays in italics only.
const BABEL: ReadonlyMap<string, string> = new Map([
  ["hr", "croatian"], ["en", "english"], ["de", "ngerman"], ["fr", "french"], ["it", "italian"], ["la", "latin"],
  ["es", "spanish"], ["sl", "slovene"],
]);

const PREFIX = { heading: "sec", formula: "eq", codeBlock: "lst", box: "box", table: "tab", image: "fig" } as const;
type Target = keyof typeof PREFIX;
const labelOf = (type: Target, id: string): string => `${PREFIX[type]}:${id}`;

const BOX_ENV = { definition: "definicija", theorem: "teorem", lemma: "lema", corollary: "korolar", example: "primjer", remark: "napomena", proof: "proof" } as const;
// The listings package's own language names (KOD-JEZICI-WEB: C++, MATLAB, Verilog and VHDL are listings built-ins too).
const LISTING: Partial<Record<CodeLanguage, string>> = {
  c: "C", cpp: "C++", html: "HTML", java: "Java", javascript: "JavaScript", matlab: "Matlab", python: "Python", r: "R",
  sql: "SQL", verilog: "Verilog", vhdl: "VHDL",
  // Ostali jezici nemaju zadanu definiciju u paketu listings; njihov ispis ide bez bojenja.
  assembly: "{[x86masm]Assembler}", bash: "bash", csharp: "{[Sharp]C}", php: "PHP",
};

const LISTING_END = "\\end{lstlisting}";
/** Characters that may open an escape to LaTeX in a listing; the first one the code does not use is taken. */
const ESCAPE_CHARS = ["`", "@", "|", "!", "?"] as const;

/**
 * A code block as a listing. The code is written as it is; only a line that would end the listing early
 * (`\end{lstlisting}` in the code) writes its backslash through an escape character the code does not use.
 */
function listing(options: string[], code: string): string {
  let body = code;
  if (code.includes(LISTING_END)) {
    const escape = ESCAPE_CHARS.find((c) => !code.includes(c));
    if (escape !== undefined) {
      options.push(`escapechar=${escape}`);
      body = code.split(LISTING_END).join(`${escape}\\textbackslash{}${escape}end{lstlisting}`);
    }
  }
  return `\\begin{lstlisting}[${options.join(",")}]\n${body}\n\\end{lstlisting}`;
}

type Ctx = {
  readonly sources: ReadonlyMap<string, DocumentSource>;
  readonly targets: ReadonlyMap<string, Target>;
  readonly citations: TexCitations;
  readonly cited: Set<string>;
  /** The key of every source, the same one literatura.bib gives it. */
  readonly keys: ReadonlyMap<string, string>;
  /** The number each cited source will have in the list, for a numbered style. */
  readonly numbers: () => ReadonlyMap<string, number>;
  readonly images: TexImages;
  readonly mainLanguage: string;
  readonly fieldText: ReturnType<typeof fieldTexts>;
  /** babel names of the other languages the marks ask for. */
  readonly languages: Set<string>;
};

function markText(text: string, marks: readonly MarkV4[], ctx: Ctx): string {
  let out = texEscape(text);
  for (const mark of marks) {
    if (mark === "bold") out = `\\textbf{${out}}`;
    else if (mark === "italic") out = `\\textit{${out}}`;
    else if (mark === "sup") out = `\\textsuperscript{${out}}`;
    else if (mark === "sub") out = `\\textsubscript{${out}}`;
    else if (typeof mark === "object" && mark.type === "lang") {
      out = `\\textit{${out}}`;
      // The marked words are hyphenated and typeset by their own language's rules.
      const language = BABEL.get(mark.lang);
      if (language !== undefined && language !== ctx.mainLanguage) {
        ctx.languages.add(language);
        out = `\\foreignlanguage{${language}}{${out}}`;
      }
    }
    else if (typeof mark === "object" && mark.type === "link") out = `\\href{${hrefEscape(mark.href)}}{${out}}`;
  }
  return out;
}

// A citation of the text, tied to its list entry. `[2]` and `[2, str. 5]` of a numbered style are LaTeX's own \cite;
// every other form keeps the words of the institution's style and links them to the entry.
function cite(sourceId: string, text: string, ctx: Ctx): string {
  const key = ctx.keys.get(sourceId);
  // A citation of several sources may name first one that is not listed; its words stay.
  if (key === undefined) return texEscape(text);
  const numbered = /^\[(\d+)(?:, ([^\]]+))?\]$/.exec(text);
  if (numbered && Number(numbered[1]) === ctx.numbers().get(sourceId)) {
    return numbered[2] === undefined ? `\\cite{${key}}` : `\\cite[{${texEscape(numbered[2])}}]{${key}}`;
  }
  return `\\navod{${key}}{${texEscape(text)}}`;
}

function inline(children: readonly InlineNodeV4[], ctx: Ctx): string {
  // A citation inside a footnote is met at the footnote's place, before the citations after it.
  const inOrder = withFootnoteContent(children);
  if (inOrder !== children) for (const c of inOrder) {
    const source = c.type === "citation" ? ctx.sources.get(c.sourceId) : undefined;
    if (source === undefined) continue;
    ctx.cited.add(source.id);
    ctx.citations.inText(source);
  }
  const cites = blockCitations(children, (c): c is Extract<InlineNodeV4, { type: "citation" }> => c.type === "citation", (c) => {
    if (ctx.citations.words !== undefined) {
      for (const part of citedSourcesOf(c as unknown as CitationNodeV5)) if (ctx.sources.has(part.sourceId)) ctx.cited.add(part.sourceId);
      return ctx.citations.words(c);
    }
    const source = ctx.sources.get(c.sourceId);
    if (source === undefined) return null;
    ctx.cited.add(c.sourceId);
    return withVia(ctx.citations.inText(source, c.locator), "via" in c ? (c.via as string | undefined) : undefined);
  });
  return children.map((c) => {
    switch (c.type) {
      case "text": return markText(c.text, c.marks, ctx);
      case "hardBreak": return "\\newline{}\n";
      case "inlineFormula": return `$${normalizeUnits(c.tex)}$`;
      case "footnote": return `\\footnote{${c.content ? inline(c.content, ctx) : texEscape(c.text)}}`;
      case "crossReference": {
        const kind = ctx.targets.get(c.targetId);
        return kind === undefined ? "[referenca?]" : `\\ref{${labelOf(kind, c.targetId)}}`;
      }
      case "field": return c.field === "pageCount" ? "\\pageref{LastPage}" : texEscape(ctx.fieldText(c));
      case "citation": {
        const text = cites.get(c) ?? null;
        return text === null ? "[?]" : cite(c.sourceId, text, ctx);
      }
    }
  }).join("");
}

const plain = (children: readonly TextNodeV4[]): string => children.map((c) => breakAsText(c).text).join("");

// A row in the standard 12 pt, one-and-a-half-spaced export is about 21 pt high.
// Allow space for the caption and source and let longer grids break between rows.
const FLOAT_ROWS = 24;

type Table = Extract<DocumentNodeV4, { type: "table" }>;

/** Right-aligned numeric columns only. Invisible padding leaves the original separator and precision intact. */
function decimalPlaces(node: Table, column: number): number {
  if (node.columnAligns?.[column] !== "right") return 0;
  let places = 0;
  for (let row = node.header ? 1 : 0; row < node.rows.length; row++) {
    const value = node.rows[row]![column];
    if (!value) continue;
    const match = /^[+-]?[0-9]+(?:[.,]([0-9]+))?$/u.exec(value);
    if (!match) return 0;
    places = Math.max(places, match[1]?.length ?? 0);
  }
  return places;
}

function decimalPadding(value: string, places: number): string {
  if (!places || !value) return "";
  const separator = value.search(/[.,]/u);
  const missing = separator < 0 ? places : places - (value.length - separator - 1);
  return missing > 0 ? `\\phantom{${separator < 0 ? "." : ""}${"0".repeat(missing)}}` : "";
}

function table(node: Table, ctx: Ctx): string {
  const cols = Math.max(1, ...node.rows.map((r) => r.length));
  const align = Array.from({ length: cols }, (_, i) =>
    node.columnAligns?.[i] === "center" ? "c" : node.columnAligns?.[i] === "right" ? "r" : "l");
  const spec = `|${align.join("|")}|`;
  const decimals = align.map((_, i) => decimalPlaces(node, i));
  const long = node.rows.length > FLOAT_ROWS;
  // A validated merge has text at its top left only. The placeholder on each
  // following row still spans the same columns so no interior border reappears.
  const spans = new Map<number, NonNullable<Table["merges"]>[number]>();
  for (const merge of node.merges ?? []) {
    for (let i = 0; i < merge.rowSpan; i++) spans.set((merge.row + i) * cols + merge.column, merge);
  }
  const rows = node.rows.map((row, r) => {
    const cells: string[] = [];
    const rules: string[] = [];
    let start = 0;
    for (let c = 0; c < cols;) {
      const merge = spans.get(r * cols + c);
      const width = merge?.columnSpan ?? 1;
      const raw = row[c] ?? "";
      const own = cellCitationAt(node, r, c);
      const cited = own ? (raw && " ") + inline([own as InlineNodeV4], ctx) : "";
      let text = texEscape(raw);
      if (node.header && r === 0) text = `\\textbf{${text}${cited}}`;
      else text += (width === 1 ? decimalPadding(raw, decimals[c]!) : "") + cited;
      if (merge && merge.rowSpan > 1) {
        if (merge.row === r) text = `\\multirow{${merge.rowSpan}}{*}{${text}}`;
        if (r + 1 < merge.row + merge.rowSpan) {
          if (start < c) rules.push(`\\cline{${start + 1}-${c}}`);
          start = c + width;
        }
      }
      if (width > 1) text = `\\multicolumn{${width}}{${c === 0 ? "|" : ""}${align[c]}|}{${text}}`;
      cells.push(text);
      c += width;
    }
    // Never rule or break a page through a continuing multirow cell.
    if (start && start < cols) rules.push(`\\cline{${start + 1}-${cols}}`);
    const rule = start ? rules.join("") : "\\hline";
    return cells.join(" & ") + " \\\\" + (long && start ? "*" : "")
      + (r === node.rows.length - 1 ? "" : rule ? " " + rule : "");
  });
  const label = `\\label{${labelOf("table", node.id)}}`;
  const source = node.source ? `{\\small ${texEscape(sourceLine(node.source))}}` : "";
  if (long) {
    const caption = node.title ? `\\caption{${texEscape(node.title)}}${label}\\\\` : `\\noalign{${label}}`;
    // A header joined to the body must not duplicate body cells on later pages.
    const repeat = node.header && !node.merges?.some(m => m.row === 0 && m.rowSpan > 1);
    const header = repeat ? rows.shift() : undefined;
    const head = header ? [header, "\\endfirsthead", "\\hline", header, "\\endhead"] : [];
    return [`\\begin{longtable}{${spec}}`, caption, "\\hline", ...head, ...rows, "\\hline", "\\end{longtable}", source].join("\n");
  }
  const caption = node.title ? `\\caption{${texEscape(node.title)}}${label}` : label;
  return ["\\begin{table}[htbp]", "\\centering", caption, `\\begin{tabular}{${spec}}`, "\\hline",
    ...rows, "\\hline", "\\end{tabular}" + (source ? "\\\\\n" + source : ""), "\\end{table}"].join("\n");
}

/** A display formula. A multi-line calculation (`align*` with step tags) cannot sit in `equation`, so it stands alone and the label goes on its last step. */
function formulaBlock(id: string, tex: string): string {
  const body = normalizeUnits(tex);
  const label = `\\label{${labelOf("formula", id)}}`;
  // Rows (3a), (3b): the label of the whole formula stands outside the rows, so \ref gives (3).
  if (isSubNumbered(body)) return `\\begin{subequations}${label}\n${body.trim()}\n\\end{subequations}`;
  if (!isMultiline(body)) return `\\begin{equation}${label}\n${body}\n\\end{equation}`;
  const lastTag = body.lastIndexOf("\\tag{");
  const close = lastTag === -1 ? -1 : body.indexOf("}", lastTag);
  return close === -1 ? body : `${body.slice(0, close + 1)}${label}${body.slice(close + 1)}`;
}

const ALIGN = { left: "\\raggedright", center: "\\centering", right: "\\raggedleft" } as const;
const fraction = (percent: number): string => String(Number((percent / 100).toFixed(2))).replace(/^0\./, ".");

// A figure always has a caption (empty without a title) so that its label gives the figure's number to \ref.
function image(node: Extract<DocumentNodeV4, { type: "image" }>, ctx: Ctx): string {
  const file = node.attachmentId === undefined ? undefined : ctx.images.get(node.attachmentId);
  const width = fraction(node.widthPercent);
  let picture: string;
  if (file === undefined) picture = `\\fbox{\\parbox{0.8\\textwidth}{\\centering ${m.latex.imagePlaceholder}}}`;
  else if (node.crop === undefined) picture = `\\includegraphics[width=${width}\\textwidth]{${file.path}}`;
  else {
    const c = node.crop;
    // adjustbox: trim is left bottom right top, as parts of the picture's own width and height; clip hides the rest.
    picture = `\\adjustbox{trim={${fraction(c.left)}\\width ${fraction(c.bottom)}\\height ${fraction(c.right)}\\width ${fraction(c.top)}\\height},clip,width=${width}\\textwidth}{\\includegraphics{${file.path}}}`;
  }
  const source = node.source ? `\n{\\small ${texEscape(sourceLine(node.source))}}` : "";
  return `\\begin{figure}[htbp]\n${ALIGN[node.align]}\n${picture}\n\\caption{${node.title ? texEscape(node.title) : ""}}\\label{${labelOf("image", node.id)}}${source}\n\\end{figure}`;
}

function block(node: DocumentNodeV4, ctx: Ctx): string {
  switch (node.type) {
    case "heading": {
      const cmd = node.level === 1 ? "section" : node.level === 2 ? "subsection" : "subsubsection";
      return `\\${cmd}{${inline(node.children, ctx)}}\\label{${labelOf("heading", node.id)}}`;
    }
    case "paragraph": return inline(node.children, ctx);
    case "quote": return `\\begin{quote}\n${inline(node.children, ctx)}\n\\end{quote}`;
    case "bulletItem":
    case "orderedItem": return `\\item${node.type === "bulletItem" ? checkbox(node.checked) : ""} ${inline(node.children, ctx)}`;
    case "formula": return formulaBlock(node.id, node.tex);
    case "codeBlock": return listing([
      `label={${labelOf("codeBlock", node.id)}}`,
      ...(node.caption ? [`caption={${texEscape(node.caption)}}`] : []),
      ...(node.language && LISTING[node.language] ? [`language=${LISTING[node.language]}`] : []),
    ], plain(node.children));
    // `title` stands over the text without a number of its own: the sheet does not number music.
    case "music": return listing(node.caption ? [`title={${texEscape(node.caption)}}`] : [], node.source);
    case "box": {
      const env = BOX_ENV[node.kind];
      const body = node.children.map((p) => inline(p.children, ctx)).join("\n\n");
      return `\\begin{${env}}\\label{${labelOf("box", node.id)}}\n${body}\n\\end{${env}}`;
    }
    case "pageBreak": return "\\newpage";
    case "horizontalRule": return "\\noindent\\rule{\\linewidth}{0.4pt}";
    case "table": return table(node, ctx);
    case "image": return image(node, ctx);
  }
}

const LISTING_CROATIAN =
  "\\lstset{literate={č}{{\\v{c}}}1 {ć}{{\\'c}}1 {š}{{\\v{s}}}1 {ž}{{\\v{z}}}1 {đ}{{\\dj}}1 {Č}{{\\v{C}}}1 {Ć}{{\\'C}}1 {Š}{{\\v{S}}}1 {Ž}{{\\v{Z}}}1 {Đ}{{\\DJ}}1}";

// V5 tables keep their alignment. An extended or incomplete source never reaches the style engine: the caller then
// gives the finished words (`TexCitations.words`).
type TexDocument = CanonicalDocumentV4 | (Omit<CanonicalDocumentV5, "sources"> & { sources: DocumentSource[] });

/** The whole `.tex` text of a work. */
export function buildTex(doc: TexDocument, opts: TexOptions): string {
  const page = opts.page ?? DEFAULT_PAGE;
  const targets = new Map<string, Target>();
  for (const n of doc.nodes) if (n.type in PREFIX) targets.set(n.id, n.type as Target);
  const mainLanguage = BABEL.get(opts.language ?? "hr")!;
  const sources = new Map(doc.sources.map((s) => [s.id, s]));
  const cited = new Set<string>();
  const keys = citationKeys(doc.sources);
  const ordered = () => opts.citations.order(doc.sources.filter((s) => cited.has(s.id)));
  const ctx: Ctx = {
    sources, targets, citations: opts.citations, cited, images: opts.images ?? new Map(), mainLanguage, fieldText: fieldTexts(doc, new Date()), languages: new Set(),
    keys: new Map(doc.sources.map((s, i) => [s.id, keys[i]!])),
    // A numbered style counts in the order the text cites, so a number is known as soon as its citation is met.
    numbers: () => new Map(ordered().map((s, i) => [s.id, i + 1])),
  };

  const body: string[] = [];
  let list: "itemize" | "enumerate" | null = null;
  const close = () => { if (list !== null) { body.push(`\\end{${list}}`); list = null; } };
  for (const node of doc.nodes) {
    const want = node.type === "bulletItem" ? "itemize" : node.type === "orderedItem" ? "enumerate" : null;
    if (want !== list) { close(); if (want !== null) { body.push(`\\begin{${want}}`); list = want; } }
    body.push(block(node, ctx));
  }
  close();

  // The list is a thebibliography, so every citation above points at its entry. A numbered style's own number
  // would be written twice (LaTeX numbers the entries), so it is left to LaTeX; other styles show no number.
  const entries = ordered().map((s, i) => {
    const line = opts.citations.entry(s);
    const marker = [`[${i + 1}] `, `${i + 1}. `].find((m) => line.startsWith(m));
    return { key: ctx.keys.get(s.id)!, text: texEscape(marker === undefined ? line : line.slice(marker.length)), numbered: marker !== undefined };
  });
  const unnumbered = entries.some((e) => !e.numbered);
  const literature = entries.length === 0 ? [] : [
    `\\renewcommand{\\refname}{${m.latex.bibliography}}`,
    "\\begin{thebibliography}{99}",
    ...entries.map((e) => `\\bibitem{${e.key}} ${e.text}`),
    "\\end{thebibliography}",
  ];

  const cover = doc.cover;
  const authorLine = [cover?.study, cover?.place].filter((v): v is string => !!v).map(texEscape).join(", ");
  return [
    // The article class has only 10, 11 and 12 pt; any other size stays 12.
    `\\documentclass[${[10, 11, 12].includes(page.size) ? page.size : 12}pt,a4paper]{article}`,
    "\\usepackage[utf8]{inputenc}",
    "\\usepackage[T1]{fontenc}",
    // Text only; formulas and code keep their own fonts.
    ...(opts.times ? ["\\renewcommand{\\rmdefault}{ptm}"] : []),
    // babel takes the last option as the main language of the document.
    `\\usepackage[${[...[...ctx.languages].sort(), mainLanguage].join(",")}]{babel}`,
    `\\usepackage[${geometry(page.margins)}]{geometry}`,
    "\\usepackage{setspace}",
    "\\usepackage{amsmath,amssymb,amsthm}",
    // ED-128: chemistry formulas (\ce, \pu) need mhchem; only when the work has one.
    ...(body.some((line) => /\\(?:ce|pu)\{/.test(line)) ? ["\\usepackage[version=4]{mhchem}"] : []),
    ...(doc.nodes.some(n => n.type === "table" && n.rows.length > FLOAT_ROWS) ? ["\\usepackage{longtable}"] : []),
    ...(doc.nodes.some(n => n.type === "table" && n.merges?.some(m => m.rowSpan > 1)) ? ["\\usepackage[longtable]{multirow}"] : []),
    ...(body.some((line) => line.includes("\\pageref{LastPage}")) ? ["\\usepackage{lastpage}"] : []),
    "\\usepackage{graphicx}",
    ...(body.some((line) => line.includes("\\adjustbox{")) ? ["\\usepackage{adjustbox}"] : []),
    "\\usepackage{listings}",
    "\\usepackage[hidelinks]{hyperref}",
    ...(body.some((line) => line.includes("\\navod{")) ? ["\\DeclareRobustCommand{\\navod}[2]{\\nocite{#1}\\hyperlink{cite.#1}{#2}}"] : []),
    ...(unnumbered ? ["\\makeatletter\\renewcommand{\\@biblabel}[1]{}\\makeatother"] : []),
    SPACING.get(page.spacing) ?? `\\setstretch{${Math.round((page.spacing / 1.2) * 100) / 100}}`,
    "\\theoremstyle{definition}",
    "\\newtheorem{definicija}{Definicija}",
    "\\newtheorem{teorem}{Teorem}",
    "\\newtheorem{lema}{Lema}",
    "\\newtheorem{korolar}{Korolar}",
    "\\newtheorem{primjer}{Primjer}",
    "\\newtheorem{napomena}{Napomena}",
    "\\lstset{basicstyle=\\ttfamily\\small,breaklines=true,numbers=left,captionpos=b}",
    // Black and white for print; a wrapped line of code is marked where it goes on.
    "\\lstset{keywordstyle=\\bfseries,commentstyle=\\itshape,stringstyle=\\ttfamily,postbreak=\\mbox{$\\hookrightarrow$\\space}}",
    // KOD-JEZICI-WEB: listings reads bytes, so Croatian letters in a comment or a string are written as accents.
    ...(body.some((line) => line.startsWith("\\begin{lstlisting}") && /[čćšžđČĆŠŽĐ]/.test(line)) ? [LISTING_CROATIAN] : []),
    `\\title{${texEscape(opts.title || m.latex.untitled)}}`,
    `\\author{${authorLine}}`,
    `\\date{${cover?.date ? texEscape(cover.date) : ""}}`,
    "\\begin{document}",
    "\\maketitle",
    "\\tableofcontents",
    "\\newpage",
    "",
    // Items of one list stay on consecutive lines; everything else is a paragraph apart.
    body.join("\n\n").replace(/\n\n(\\item|\\end\{(?:itemize|enumerate)\})/g, "\n$1").replace(/(\\begin\{(?:itemize|enumerate)\})\n\n/g, "$1\n"),
    "",
    ...literature,
    "\\end{document}",
    "",
  ].join("\n");
}

/** The name of the downloaded file. */
export const TEX_FILE = "rad.tex";
/** The name of the package of a work with pictures: `rad.tex` and `slike/`. */
export const TEX_PACKAGE_FILE = "rad.zip";
