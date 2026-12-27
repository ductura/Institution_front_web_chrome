/**
 * ED-POB-145: a numbered `align` is one formula whose rows are (3a), (3b): the formula keeps its one number and
 * each row gets a letter after it. KaTeX has no `subequations` and would count the rows on its own, so the screen
 * draws `align*` with the tags written out; the LaTeX export uses `subequations` itself. A row of words between
 * the equations carries `\notag` and gets no letter, a row with its own `\tag` keeps it.
 */
import { rowsOf } from "./shapes.ts";

const ALIGN = /^\s*\\begin\{align\}(.*)\\end\{align\}\s*$/s;
const UNNUMBERED = /\s*\\(?:notag|nonumber)(?![A-Za-z])/g;

export const isSubNumbered = (tex: string): boolean => ALIGN.test(tex);

/** `number` is the formula's own, as drawn: "(3)"; without one the rows are (a), (b). */
export function subNumbered(tex: string, number = ""): string {
  const found = ALIGN.exec(tex);
  if (!found) return tex;
  const rows = rowsOf(found[1]!);
  if (rows.length > 1 && rows.at(-1)!.trim() === "") rows.pop();
  const whole = number.replace(/[()]/g, "");
  let letter = 0;
  const tagged = rows.map((row) => {
    const bare = row.replace(UNNUMBERED, "");
    if (bare !== row || /\\tag(?![A-Za-z])/.test(row)) return bare.trimEnd();
    return `${row.trimEnd()} \\tag{${whole}${String.fromCharCode(97 + (letter++ % 26))}}`;
  });
  return `\\begin{align*}${tagged.join("\\\\")}\\end{align*}`;
}
