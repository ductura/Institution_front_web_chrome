/**
 * How the citations of the text read, on the student's sheet and in the teacher's view of a submitted document: the
 * mark of a source that is not listed, the source a work is cited from, and one bracket for citations that touch.
 * Pure: text in, text out.
 */
export const MISSING_SOURCE = "(izvor nije u popisu)";

/** ED-CIJELI (prototype app.js citeInner): "(Bell, 1973, cit. prema Autor, 2020)"; the brackets of the style stay outside. */
export function withVia(line: string, via: string | undefined): string {
  if (via === undefined || via.trim() === "") return line;
  const wrapped = /^([([])(.*)([)\]])$/s.exec(line);
  return wrapped ? `${wrapped[1]}${via}, cit. prema ${wrapped[2]}${wrapped[3]}` : `${via}, cit. prema ${line}`;
}

/**
 * ED-CIJELI (B39, prototype app.js jn/jp, editor.css .cite.jn/.jp): two citations that touch read as one bracket,
 * "(Alfa, 2020; Beta, 1973)": the first loses its closing bracket, the second its opening one and gets "; ".
 * A run of three or more reads as one bracket too, so the joins are found on the unchanged texts first.
 * `touches[i]`: citation i stands directly after citation i - 1. A null is a citation without a source to show.
 */
export function joinedCitations(lines: readonly (string | null)[], touches: readonly boolean[]): string[] {
  const bracketed = (line: string | null | undefined) => typeof line === "string" && line.startsWith("(") && line.endsWith(")");
  const joins = lines.map((line, i) => touches[i] === true && bracketed(line) && bracketed(lines[i - 1]));
  return lines.map((line, i) => {
    if (line === null) return MISSING_SOURCE;
    const cut = joins[i + 1] === true ? line.slice(0, -1) : line;
    return joins[i] === true ? `; ${cut.slice(1)}` : cut;
  });
}

/**
 * The same texts for the sheet, where each citation is a box of its own: the semicolon is drawn in the box before it, so
 * there is no gap in front of it and no line starts with one. The split above is shared with the server and stays.
 */
export const drawnCitations = (texts: readonly string[]): string[] =>
  texts.map((text, i) => `${text.replace(/^; /u, "")}${texts[i + 1]?.startsWith("; ") ? "; " : ""}`);

/**
 * The text of every citation of one block, by its node, with neighbours that touch in one bracket; for the readers of the
 * canonical document (the teacher's view, the exported file). `textOf` is asked in text order; null: no source to show.
 */
export function blockCitations<T extends { readonly type: string }, C extends T>(
  children: readonly T[], isCitation: (node: T) => node is C, textOf: (citation: C) => string | null,
): Map<T, string | null> {
  const cited = children.filter(isCitation);
  const lines = cited.map(textOf);
  const texts = joinedCitations(lines, children.flatMap((node, i) => isCitation(node) ? [i > 0 && isCitation(children[i - 1]!)] : []));
  return new Map(cited.map((node, i) => [node, lines[i] === null ? null : texts[i]!]));
}
