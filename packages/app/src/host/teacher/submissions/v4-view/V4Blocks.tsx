"use client";

import { macrosOf, WorkMacros } from "../../../editor/formula/macros";
import { captionNumbers } from "../../../../../../editor-core/src/editor/appendix-numbers";
import { tableAlignment } from "../../../../../../editor-core/src/document/document/table-alignment";
import { cellCitationAt, textColorCss, underlineCss } from "../../../../../../editor-core/src/document/document/schema";
import { createContext, useContext, type ReactNode } from "react";
import { blockSegments, type LiveBlock, type TextRange } from "@/components/teacher/comment-place";
import { FootnoteWords } from "@/components/editor/footnotes/FootnoteWords";
import commentStyles from "@/components/teacher/LiveWorkView.module.css";

import type {
  CanonicalDocumentV3, CanonicalDocumentV4, CanonicalDocumentV5, DocumentNodeV4, FieldNode, InlineNodeV4, ParagraphNodeV4, TextNodeV4,
} from "../../../../../../editor-core/src/document/document/schema.ts";
import { FIELD_LABELS, fieldTexts } from "../../../../../../editor-core/src/document/document/fields";
import { equationNumbers } from "../../../../../../editor-core/src/editor/equation-numbers";
import { definitionStyle, itemMarker, listLevelOf, orderedListNumbers } from "../../../../../../editor-core/src/lists/numbering.ts";
import { sourceLine } from "../../../../../../editor-core/src/document/source-line";
import { Formula } from "../../../shared/work-paper/Formula";
import { v4ViewMessages as text } from "../../../shared/work-paper/messages.hr";
import "../../../editor/table/table-sheet.css";
import { MISSING_SOURCE } from "../../../editor/sources-mention/citation-text";
import { NO_REFERENCES, referencesOf, type References } from "./references";
import type { ReferenceStyle } from "../work-style";
import { FootnoteList, LiteratureList } from "./Notes";
import V4Image from "../../../shared/work-paper/V4Image";
import { PastBudget, usePastBudget } from "../../../shared/work-paper/past-budget";

/**
 * A submitted v4 document for the teacher, read only (WEB-V21-STEM-NASTAVNIK-PRIKAZ): formula (KaTeX,
 * local), code with line numbers (never run), box, table and images from the authorized attachment
 * route. paint.ts loads the formula styles, the same ones as in the editor. Nothing is editable and no link is followed: a link mark shows its text only.
 */
type MarksByBlock = ReadonlyMap<string, readonly TextRange[]>;

/** The citations and footnotes of the document being shown (ED-PREDAJE-PRIKAZ): the atoms read their text from here. */
const ReferencesContext = createContext<References>(NO_REFERENCES);
/** What each field of the document says. Its date is that of the saved version, which this page is not told, so the date stays a label. */
const FieldsContext = createContext<(field: FieldNode) => string>((field) => FIELD_LABELS[field.field]);

export default function V4Blocks({ document, marks = [], style }: {
  document: CanonicalDocumentV3 | CanonicalDocumentV4 | CanonicalDocumentV5;
  marks?: readonly TextRange[];
  /** The citation style of the work; without it the default. */
  style?: ReferenceStyle;
}) {
  const byBlock = new Map<string, TextRange[]>();
  for (const mark of marks) {
    const ranges = byBlock.get(mark.nodeId);
    if (ranges) ranges.push(mark);
    else byBlock.set(mark.nodeId, [mark]);
  }
  // ED-OGL-POPISI: a v5 list counts per level (1., a), i.), with the editor's and the export's one function.
  const numbers = orderedListNumbers(document.nodes, { levels: document.schemaVersion === 5 });
  const captions = captionNumbers();
  const equation = equationNumbers();
  const references = referencesOf(document, style);
  const past = usePastBudget(document.nodes, macrosOf(document));
  return (
    <WorkMacros.Provider value={macrosOf(document)}><PastBudget.Provider value={past}><ReferencesContext.Provider value={references}><FieldsContext.Provider value={fieldTexts(document as CanonicalDocumentV4)}>
      <article data-submitted-text="" data-v4={document.schemaVersion === 4 ? "true" : undefined} data-schema-version={document.schemaVersion}>
        {document.nodes.map((node, i) => {
          const counted = captions(node);
          return node.type === "image"
            ? <V4Image key={node.id} node={node} number={counted!.value} />
            : <Block key={node.id} node={node as Exclude<DocumentNodeV4, { type: "image" }>} number={numbers[i] ?? null} equation={equation(node)} marks={byBlock} />;
        })}
        <FootnoteList notes={references.footnotes} formatted={new Map([...references.formatted].map(([place, note]) =>
          [place, <FootnoteWords key={place} note={note} cite={(cited) => references.citations.get(cited) ?? MISSING_SOURCE} />]))} />
        {references.basic && <p>Izvori su prikazani prema redoslijedu navođenja, bez oblikovanja odabranim stilom.</p>}
        <LiteratureList entries={references.literature} style={style} />
      </article>
    </FieldsContext.Provider></ReferencesContext.Provider></PastBudget.Provider></WorkMacros.Provider>
  );
}

function Block({ node, number, equation, marks }: {
  node: Exclude<DocumentNodeV4, { type: "image" }>;
  number: string | null;
  equation?: string | undefined;
  marks: MarksByBlock;
}): ReactNode {
  const ranges = marks.get(node.id) ?? [];
  switch (node.type) {
    case "heading": return <h4 data-node-id={node.id}><Inlines node={node} ranges={ranges} /></h4>;
    case "paragraph": return <p data-node-id={node.id} style={definitionStyle((node as { definition?: unknown }).definition)}><Inlines node={node} ranges={ranges} /></p>;
    case "bulletItem": return <p data-node-id={node.id} {...levelOf(node)}><span data-atom="list-label" aria-hidden="true">{itemMarker(node, node.level) ?? "•"} </span><Inlines node={node} ranges={ranges} /></p>;
    // The number is derived from the block order (never stored), as the editor and the export do.
    case "orderedItem": return <p data-node-id={node.id} {...levelOf(node)}><span data-atom="list-label">{number} </span><Inlines node={node} ranges={ranges} /></p>;
    case "quote": return <blockquote data-node-id={node.id}><Inlines node={node} ranges={ranges} /></blockquote>;
    case "formula": return <Formula tex={node.tex} display itemId={node.id} number={equation} node={node} />;
    case "codeBlock": return <Code node={node} ranges={ranges} />;
    case "box": return <Box kind={node.kind} paragraphs={node.children} marks={marks} />;
    case "table": return <Table node={node} />;
    case "music": return (
      <figure data-code="true">
        <figcaption>{node.caption ?? text.musicLabel}</figcaption>
        <pre data-node-id={node.id}><code>{node.source}</code></pre>
      </figure>
    );
    case "pageBreak": return <hr aria-label={text.pageBreak} />;
    case "horizontalRule": return <hr data-rule="" />;
  }
}

/** A v5 list item's level (1 to 8) as an indent the reader sees; level 0 and every v1 to v4 item stay as they were. */
function levelOf(node: { level?: unknown }): { "data-level"?: number; style?: { marginInlineStart: string } } {
  const level = listLevelOf(node.level);
  return level === 0 ? {} : { "data-level": level, style: { marginInlineStart: `${level * 1.5}em` } };
}

export function Run({ node, marked = false }: { node: Pick<TextNodeV4, "text"> & { marks: readonly TextNodeV4["marks"][number][] }; marked?: boolean }) {
  const has = (m: string) => node.marks.some((x) => (typeof x === "string" ? x : x.type) === m);
  let out: ReactNode = node.text;
  // A segment cut around a comment may hold the newline of a line break.
  if (node.text.includes("\n")) out = <span style={{ whiteSpace: "pre-wrap" }}>{out}</span>;
  if (has("sup")) out = <sup>{out}</sup>;
  if (has("sub")) out = <sub>{out}</sub>;
  if (has("underline")) out = <u>{out}</u>;
  for (const mark of node.marks) {
    if (typeof mark === "string") continue;
    if (mark.type === "underlineStyle") out = <span style={underlineCss(mark.style, mark.color)}>{out}</span>;
    if (mark.type === "textColor") out = <span style={{ color: textColorCss(mark.color) }}>{out}</span>;
    if (mark.type === "lang") out = <span lang={mark.lang}>{out}</span>;
    if (mark.type === "highlight") out = <mark style={{ backgroundColor: mark.color }}>{out}</mark>;
  }
  if (has("italic")) out = <em>{out}</em>;
  if (has("bold")) out = <strong>{out}</strong>;
  return marked ? <mark className={commentStyles.mark}>{out}</mark> : out;
}

function Inline({ node }: { node: InlineNodeV4 }) {
  const references = useContext(ReferencesContext);
  const fieldText = useContext(FieldsContext);
  switch (node.type) {
    case "text": return <Run node={node} />;
    case "hardBreak": return <span style={{ whiteSpace: "pre-wrap" }}>{"\n"}</span>;
    case "inlineFormula": return <span data-atom={node.type}><Formula tex={node.tex} display={false} node={node} /></span>;
    case "citation":
    case "footnote": {
      const number = references.footnoteNumbers.get(node);
      if (node.type === "citation" && number === undefined) {
        return <span data-atom={node.type}>{references.citations.get(node) ?? MISSING_SOURCE}</span>;
      }
      return <sup data-atom={node.type} aria-label={number === undefined ? undefined : text.footnoteMark(number)}>{number}</sup>;
    }
    case "field": return <span data-atom={node.type}>{fieldText(node)}</span>;
    case "crossReference": {
      const number = references.chapterNumbers.get(node.targetId);
      return <span data-atom={node.type}>{number === undefined ? text.crossReference : text.chapter(number)}</span>;
    }
  }
}

function Inlines({ node, ranges }: { node: LiveBlock; ranges: readonly TextRange[] }) {
  if (ranges.length === 0) return <>{node.children.map((child, i) => <Inline key={i} node={child} />)}</>;
  return <>{blockSegments(node, ranges).map((segment, i) => "atom" in segment
    ? <Inline key={i} node={segment.atom} /> : <Run key={i} node={segment} marked={segment.marked} />)}</>;
}

function Code({ node, ranges }: { node: Extract<DocumentNodeV4, { type: "codeBlock" }>; ranges: readonly TextRange[] }) {
  const source = node.children.map((c) => c.text).join("");
  const lines = source.split("\n");
  let offset = 0;
  return (
    <figure data-code="true">
      <figcaption>
        {text.codeLabel} ({node.language ?? text.codeNoLanguage}){node.caption ? ": " + node.caption : ""}. {text.codeRunNote}
      </figcaption>
      <pre data-node-id={node.id}><code>
        {lines.map((line, i) => {
          const start = offset;
          const end = start + line.length;
          offset = end + 1;
          const marks = ranges.filter((range) => range.start < end && range.end > start)
            .map((range) => ({ ...range, start: range.start - start, end: range.end - start }));
          const content = marks.length === 0 ? line
            : <Inlines node={{ ...node, children: [{ type: "text", text: line, marks: [] }] }} ranges={marks} />;
          return <span key={i} data-line={i + 1}><span data-atom="line-number" aria-hidden="true">{i + 1}  </span>
            {content}{i < lines.length - 1 ? "\n" : null}</span>;
        })}
      </code></pre>
    </figure>
  );
}

function Box({ kind, paragraphs, marks }: { kind: keyof typeof text.boxKinds; paragraphs: readonly ParagraphNodeV4[]; marks: MarksByBlock }) {
  return (
    <aside data-box={kind}>
      <strong>{text.boxKinds[kind]}</strong>
      {paragraphs.map((node) => <Block key={node.id} node={node} number={null} marks={marks} />)}
    </aside>
  );
}

function Table({ node }: { node: Extract<DocumentNodeV4, { type: "table" }> }) {
  const align = tableAlignment(node);
  const [head, ...rest] = node.rows;
  const body = node.header ? rest : node.rows;
  const references = useContext(ReferencesContext);
  const cell = (words: string, row: number, column: number) => {
    const own = cellCitationAt(node, row, column);
    return own === undefined ? words : <>{words}{words && " "}<span data-atom="citation">{references.citations.get(own) ?? MISSING_SOURCE}</span></>;
  };
  return (
    <div data-rich="table"><table>
      <caption data-studio-item={node.id} data-kind="table" data-caption={node.title}>{text.tableLabel}{node.title ? `: ${node.title}` : ""}{node.source ? `. ${sourceLine(node.source)}` : ""}</caption>
      {node.header && head !== undefined && <thead><tr>{head.map((c, i) => <th key={i} scope="col" style={align(0, i)}>{cell(c, 0, i)}</th>)}</tr></thead>}
      <tbody>{body.map((row, r) => <tr key={r}>{row.map((c, i) => <td key={i} style={align(node.header ? r + 1 : r, i)}>{cell(c, node.header ? r + 1 : r, i)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
