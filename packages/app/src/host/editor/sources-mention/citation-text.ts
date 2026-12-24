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
