import { expect, it } from "vitest";
import { toBibtex, type ExportSource } from "./export-refs";
import { parseBibtex, parseRis, planImport } from "./import-refs";

const BIB = `@book{kovac2019,
  author = {Kovač, Ana and Marko Horvat},
  title = {Pisanje rada},
  year = {2019},
  publisher = {Naklada},
  address = {Zagreb}
}
@article{peric2020,
  author = {Perić, Iva},
  title = {Članak o izvorima},
  journal = {Časopis},
  year = {2020},
  pages = {1--9}
}
@book{bez,
  author = {Nitko, Ana},
  title = {Bez nakladnika},
  year = {2018}
}`;
const RIS = `TY  - JOUR
AU  - Perić, Iva
TI  - Članak o izvorima
JO  - Časopis
PY  - 2020
SP  - 1
EP  - 9
ER  -
`;

it("parses BibTeX and RIS", () => {
  const [book] = parseBibtex(BIB);
  expect(book).toMatchObject({ type: "book", year: 2019, title: "Pisanje rada", place: "Zagreb" });
  expect(book?.authors).toEqual([{ kind: "person", family: "Kovač", given: "Ana" }, { kind: "person", family: "Horvat", given: "Marko" }]);
  expect(parseRis(RIS)[0]).toMatchObject({ type: "article", journal: "Časopis", pages: "1–9" });
});

it("imports valid records, skips doubles and counts incomplete ones", () => {
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const first = planImport(BIB, [], id, "2026-11-22");
  expect(first).toMatchObject({ kind: "done", skippedDuplicates: 0, incomplete: 1 });
  expect(first.added.map((s) => s.title)).toEqual(["Pisanje rada", "Članak o izvorima"]);
  const again = planImport(BIB, first.added, id, "2026-11-22");
  expect(again).toMatchObject({ added: [], skippedDuplicates: 2, incomplete: 1 });
  expect(planImport("nema zapisa", [], id, "2026-11-22").kind).toBe("none");
});

const one = (body: string) => parseBibtex(`@book{k, ${body}}`)[0]!;
const names = (value: string) => one(`author = {${value}}`).authors;
const person = (family: string, given: string) => ({ kind: "person", family, given });

it("reads nested braces, one-line and parenthesised entries, quoted values and missing closers of fields", () => {
  expect(one("title = {O {{LaTeX-u {i} {Bib{\\TeX}-u}}} danas}, year = 2020").title).toBe("O LaTeX-u i BibTeX-u danas");
  expect(one('title = "Navod {"} unutra", year = "2020"')).toMatchObject({ title: 'Navod " unutra', year: 2020 });
  expect(parseBibtex("@book(k, title = {A (b)}, year = 1999)")[0]).toMatchObject({ title: "A (b)", year: 1999 });
  expect(parseBibtex("% bilj. ana@primjer.example\n@comment{@book{x, title={Ne}}}\n@preamble{\"x\"}\n@book{a, title={Da}}\n@book{b, title={I ovo}}")
    .map((r) => r.title)).toEqual(["Da", "I ovo"]);
});

it("puts in @string macros and joins values with #, without growing them without end", () => {
  const [ref] = parseBibtex('@string{nak = "Ogledna {naklada}"}\n@STRING(grad = {Zagreb})\n@book{a, publisher = NAK # ", " # grad, address = grad, month = jan}');
  expect(ref).toMatchObject({ publisher: "Ogledna naklada, Zagreb", place: "Zagreb" });
  const bomb = Array.from({ length: 40 }, (_, i) => `@string{s${i + 1} = s${i} # s${i}}`).join("\n");
  const [broken] = parseBibtex(`@string{s0 = {aaaaaaaaaa}}\n${bomb}\n@book{a, author={Ana Anić}, title = s40, year = 2000}`);
  expect(broken).toEqual({ type: "book", authors: [] });
});

it("decodes LaTeX accents, letters and escaped characters, and leaves an address as it is", () => {
  const ref = one(String.raw`title = {\v{C}uvanje \'{c}irilice, \v s, \"o, \'{\i}, {\DJ}ur\dj{}evac \ss\ \& 5\% \textit{kurziv}~kraj}`);
  expect(ref.title).toBe("Čuvanje ćirilice, š, ö, í, Đurđevac ß & 5% kurziv kraj");
  expect(one(String.raw`url = {\url{https://primjer.example/~ana/a_b?x=1\&y=2}}`).url).toBe("https://primjer.example/~ana/a_b?x=1&y=2");
});

it("reads names: particles, suffixes, organizations, `and` inside braces and `and others`", () => {
  expect(names("Ludwig van Beethoven and Charles de la Vallée Poussin and van der Berg, Jan")).toEqual(
    [person("van Beethoven", "Ludwig"), person("de la Vallée Poussin", "Charles"), person("van der Berg", "Jan")]);
  expect(names("Ford, Jr., Henry and Vincent {van Gogh}")).toEqual([person("Ford", "Henry Jr."), person("van Gogh", "Vincent")]);
  expect(names("{Zavod za mir and suradnju, Zagreb} and others")).toEqual([{ kind: "organization", name: "Zavod za mir and suradnju, Zagreb" }]);
  expect(names(String.raw`\v{Z}eljko Bari\'{c}`)).toEqual([person("Barić", "Željko")]);
  expect(names("others")).toEqual([]);
  expect(names("ana anić")).toEqual([person("anić", "ana")]);
});

it("counts a broken entry as incomplete and still reads the one after it", () => {
  const text = "@book{a, author={Ana Anić}, title={Nezatvoreno, year=2000,\n@book{b, author={Iva Ivić}, title={Cijelo}, year={2001}, publisher={N}, address={Z}}\n@book{c}";
  const plan = planImport(text, [], () => "00000000-0000-4000-8000-000000000001", "2026-12-22");
  expect(plan.added.map((s) => s.title)).toEqual(["Cijelo"]);
  expect(plan.incomplete).toBe(2);
});

it("reads back every exported source of the longest list, with the characters BibTeX treats as commands", () => {
  const title = String.raw`Znakovi { } \ ~ ^ # $ % & _ and {nezatvoreno`;
  const list: ExportSource[] = Array.from({ length: 500 }, (_, i) => ({
    type: "book", year: 2000, title: `${title} ${i}`, place: "Zagreb", publisher: "A & B",
    authors: [{ kind: "organization", name: "Ured za rad and mir" }, { kind: "person", family: "de la Cruz", given: "Ana" }],
  }));
  const back = parseBibtex(toBibtex(list));
  expect(back.map((r) => r.title)).toEqual(list.map((s) => s.title));
  expect(back[0]).toMatchObject({ publisher: "A & B", authors: list[0]!.authors });
  let n = 0;
  const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
  const plan = planImport(toBibtex(list.map((s, i) => ({ ...s, title: `${i} ${s.title}` }))), [], id, "2026-12-22");
  expect(plan).toMatchObject({ incomplete: 0, skippedDuplicates: 0 });
  expect(plan.added).toHaveLength(500);
});

it.each(["\n", "\r", "\r\n"])("preserves the first RIS entry and the record numbers with a BOM and %j endings", (newline) => {
  const incomplete = "TY  - BOOK\nTI  - Drugi zapis\nER  -\n";
  const input = "\ufeff" + (RIS + incomplete).replaceAll("\n", newline);
  expect(parseRis(input)).toEqual(parseRis(RIS + incomplete));
  const result = planImport(input, [], () => "00000000-0000-4000-8000-000000000001", "2026-11-22");
  expect(result.kind).toBe("done");
  expect(result.added.map(record => record.title)).toEqual(["Članak o izvorima"]);
  expect(result.held).toMatchObject([{ n: 2, record: { title: "Drugi zapis" } }]);
});

it("keeps all records when RIS files with different line endings are joined", () => {
  const input = RIS.replaceAll("\n", "\r") + RIS.replaceAll("\n", "\r\n") + RIS;
  expect(parseRis(input)).toEqual(parseRis(RIS.repeat(3)));
});
