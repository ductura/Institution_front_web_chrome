// TEH-9: why KaTeX refuses a formula, said in one Croatian sentence with the place. KaTeX's own message is
// English and names its parser states; only the cases a student can act on get their own sentence.
import { isTexTooLarge } from "../../../../../../src/components/editor/rich/blocks/katex-bound.ts";
import { katexNow } from "./katex.ts";
import { katexMacros, NO_MACROS, type Macros } from "./macros.ts";
import { normalizeUnits } from "./units.ts";

export type TexProblem = {
  text: string;
  /** Index in the student's text where the trouble is, when it is known. */
  at: number | null;
};

const RULES: ReadonlyArray<readonly [RegExp, (m: RegExpMatchArray) => string]> = [
  [/^Undefined control sequence: (\S+)/u, (m) => `Naredba ${m[1]} ne postoji. Provjerite je li dobro napisana.`],
  [/expected '\}'|Expected '\}'/u, () => "Nedostaje zatvorena vitičasta zagrada }."],
  [/expected '\]'/u, () => "Nedostaje zatvorena uglata zagrada ]."],
  [/^Expected 'EOF', got '\}'/u, () => "Jedna zatvorena vitičasta zagrada } je viška."],
  [/^Expected 'EOF', got '&'/u, () => "Znak & smije stajati samo u matrici, sustavu ili poravnanju. Za sam znak napišite \\&."],
  [/^Expected 'EOF', got '#'/u, () => "Za znak # napišite \\#."],
  [/^Expected 'EOF', got '\\right'/u, () => "Naredba \\right nema svoj \\left."],
  [/Expected '\\right'/u, () => "Nakon \\left nedostaje \\right."],
  [/^Expected 'EOF', got '\\end'/u, () => "Naredba \\end nema svoj \\begin."],
  [/^Expected & or \\\\ or \\cr or \\end/u, () => "Okolina otvorena s \\begin nije zatvorena s \\end."],
  [/^Mismatch: \\begin\{([^}]*)\} matched by \\end\{([^}]*)\}/u, (m) => `\\begin{${m[1]}} zatvoren je s \\end{${m[2]}}. Imena moraju biti ista.`],
  [/^No such environment: (\S+)/u, (m) => `Okolina ${m[1]} ne postoji.`],
  [/^Double superscript/u, () => "Dvije potencije zaredom. Grupirajte ih vitičastim zagradama, npr. x^{a^b}."],
  [/^Double subscript/u, () => "Dva indeksa zaredom. Grupirajte ih vitičastim zagradama, npr. x_{i_j}."],
  [/^Expected group after '\^'/u, () => "Iza znaka ^ nedostaje ono što ide u potenciju."],
  [/^Expected group after '_'/u, () => "Iza znaka _ nedostaje ono što ide u indeks."],
  [/^Expected group/u, () => "Naredbi nedostaje sadržaj u vitičastim zagradama."],
  [/^Can't use function '\$'/u, () => "Znak $ ovdje ne treba: cijeli zapis već je formula."],
  [/^Too many expansions/u, () => "Zapis se ponavlja bez kraja. Uklonite definiciju koja poziva samu sebe."],
];

const TOO_LARGE = "Formula je preopsežna za prikaz. Skratite je ili je podijelite na više formula.";
const UNKNOWN = "Zapis nije ispravan.";
const REFUSED = "Naredbe koje vode izvan rada, poput \\href, \\url i \\includegraphics, nisu dopuštene.";

/** The first thing wrong with `tex`, or null when KaTeX draws it. */
export function texProblem(tex: string, display: boolean, macros: Macros = NO_MACROS): TexProblem | null {
  const source = tex.trim();
  const katex = katexNow();
  if (!source || !katex) return null;
  const read = normalizeUnits(source);
  let refused = false;
  try {
    katex.renderToString(read, {
      displayMode: display, throwOnError: true, strict: "ignore", maxSize: 20, maxExpand: 500,
      trust: () => { refused = true; return false; },
      macros: katexMacros(macros) as Record<string, string>,
    });
  } catch (error) {
    if (isTexTooLarge(error)) return { text: TOO_LARGE, at: null };
    const { rawMessage, message, position } = error as { rawMessage?: string; message: string; position?: number };
    const raw = rawMessage ?? message;
    const rule = RULES.find(([pattern]) => pattern.test(raw));
    // A rewritten unit moves the places after it, so none is named then.
    const at = read === source && typeof position === "number" ? position + (tex.length - tex.trimStart().length) : null;
    return { text: rule ? rule[1](raw.match(rule[0])!) : UNKNOWN, at };
  }
  return refused ? { text: REFUSED, at: null } : null;
}

/** The sentence with the place, as it is shown under the formula. */
export function problemSentence(tex: string, { text, at }: TexProblem): string {
  if (at === null) return text;
  return at >= tex.trimEnd().length ? `${text} Mjesto: kraj zapisa.` : `${text} Mjesto: ${[...tex.slice(0, at)].length + 1}. znak.`;
}
