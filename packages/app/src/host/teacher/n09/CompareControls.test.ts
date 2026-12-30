import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { replayBlocks } from "@/components/replay/replay-view";
import { canonicalToTiptapV4 } from "@/editor";
import { chapterDifferences } from "./chapter-differences";
import { CompareControls } from "./CompareControls";
import { compareMessages } from "./compare.messages.hr";
import { comparePages } from "../../shared/work-paper/comparison";

const NOTE = "Promjene u tablicama, bilješkama i opisima slika ubrojene su, ali nisu označene na stranici.";

function status(before: object[], after: object[], open = false, firstLater = false, gap = false, level?: string | null, reported = false) {
  const nodes = (content: object[]) => replayBlocks(canonicalToTiptapV4({ schemaVersion: 4, nodes: content, sources: [] } as never))!;
  const [a, b] = [nodes(before), nodes(after)];
  const chapters = chapterDifferences(a, b, comparePages(a, b));
  const ignore = () => undefined;
  return renderToStaticMarkup(createElement(CompareControls, {
    spans: [], first: null, second: null, firstLabel: "", secondLabel: "", onFirst: ignore, onSecond: ignore,
    chapters, chapter: open ? chapters[0]! : null, onChapter: ignore, onlyChanged: false, onOnlyChanged: ignore,
    coverChanged: false, firstLater, gap, level, reported,
  }));
}

const text = (value: string) => ({ type: "text", text: value, marks: [] });
const paragraph = (value: string, note = "Vidi prilog.") => ({ type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", children: [text(value), { type: "footnote", text: note }] });
const table = (cell: string) => ({ type: "table", id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", rows: [["Skupina", "Broj"], ["Prva", cell]], header: true, stripes: false, landscape: false, title: "Uzorak" });

it("says that a counted change in a table or a footnote has no mark on the page", () => {
  expect(status([table("12")], [table("123")])).toContain(`Dodano znakova: 1. Uklonjeno: 0. ${NOTE}`);
  expect(status([paragraph("Opis")], [paragraph("Opis", "Vidi.")], true)).toContain(NOTE);
});

it("leaves the sentence out when every counted change is marked, or nothing differs", () => {
  const marked = status([paragraph("Opis"), table("12")], [paragraph("Opis!"), table("12")]);
  expect(marked).toContain("Dodano znakova: 1. Uklonjeno: 0.");
  expect(marked).not.toContain(NOTE);
  expect(status([table("12")], [table("12")])).not.toContain(NOTE);
});

it("labels only the known endpoints in time order, even in reverse across a gap", () => {
  const formula = (tex: string) => ({ type: "formula", id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", tex });
  const html = status([formula("x+1")], [formula("x")], false, true, true);
  expect(html).toContain("Između ove dvije verzije je praznina u zapisu.");
  expect(html).toContain("<dt>Ranija verzija</dt><dd><code>x</code></dd><dt>Kasnija verzija</dt><dd><code>x+1</code></dd>");
  expect(html).not.toContain(compareMessages.inlineSlots);
  expect(status([formula("x")], [formula("x")])).not.toContain("<summary>");
});

it("says how the changes between the two are known, or where to read it when they differ", () => {
  const same = [paragraph("Opis")];
  expect(status(same, same, false, false, false, "Vrsta dokaza: uvezeno.")).toContain("<p>Vrsta dokaza: uvezeno.</p>");
  expect(status(same, same, false, false, false, null)).toContain(compareMessages.levels);
  expect(status(same, same)).not.toContain("Vrsta dokaza");
});

it("distinguishes a difference across a gap from the evidence for the recorded changes", () => {
  const observed = "Vrsta dokaza: opaženo.";
  const scope = "Vrsta dokaza odnosi se samo na zabilježene promjene.";
  const across = status([paragraph("A")], [paragraph("ABC")], false, false, true, observed);
  expect(across).toContain("Dodano znakova: 2.");
  expect(across).toContain("Rezultat je izveden usporedbom dviju verzija.");
  expect(across).toContain("Nije poznato što se događalo tijekom praznine.");
  expect(across).toContain("Uzrok nepoznat.");
  expect(across).toContain(`${scope} ${observed}`);
  const direct = status([paragraph("A")], [paragraph("ABC")], false, false, false, observed);
  expect(direct).not.toContain("Rezultat je izveden");
  expect(direct).not.toContain(scope);
  expect(direct).not.toContain("Uzrok nepoznat.");
  expect(direct).toContain(`<p>${observed}</p>`);
});

it("keeps uncertainty when endpoints agree or a checkpoint has no intervening recorded change", () => {
  const same = [paragraph("Opis")];
  const both = status(same, same, false, true, true, null);
  expect(both).toContain("Nema razlike.");
  expect(both).toContain("Nije poznato što se događalo tijekom praznine.");
  expect(both).toContain(compareMessages.levels);
  const checkpoint = status([paragraph("A")], [paragraph("AB")], false, false, true);
  expect(checkpoint).toContain("Rezultat je izveden usporedbom dviju verzija.");
  expect(checkpoint).not.toContain("Vrsta dokaza");
});

it("labels a browser report independently of a verified gap", () => {
  const reported = "Preglednik je prijavio da dio koraka između ovih verzija nije zaprimljen.";
  const observed = "Vrsta dokaza: opaženo.";
  for (const gap of [false, true]) {
    const html = status([paragraph("A")], [paragraph("ABC")], false, false, gap, observed, true);
    expect(html).toContain(`Izjavljeno pri slanju. ${reported} Uzrok nije poznat.`);
    expect(html.includes("Između ove dvije verzije je praznina u zapisu.")).toBe(gap);
    expect(html.match(/Rezultat je izveden usporedbom dviju verzija\./g)).toHaveLength(1);
    expect(html).toContain(`Vrsta dokaza odnosi se samo na zabilježene promjene. ${observed}`);
  }
});

it("reports the two inline slots without claiming the expressions were edited when they traded places", () => {
  const paragraph = (id: string, text: string, tex: string) => ({
    type: "paragraph", id, children: [{ type: "text", text, marks: [] }, { type: "inlineFormula", tex }],
  });
  const slots = (x: string, y: string) => [
    paragraph("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "A ", x),
    paragraph("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "B ", y),
  ];
  for (const reverse of [false, true]) {
    const [before, after] = reverse ? [slots("y", "x"), slots("x", "y")] : [slots("x", "y"), slots("y", "x")];
    const html = status(before, after, false, reverse);
    expect(html).not.toContain("Promijenjene formule");
    expect(html).not.toContain("Promjena u formuli");
    expect(html).toContain("Formule u uspoređenim verzijama (LaTeX)");
    expect(html).toContain("Iz usporedbe se ne može zaključiti je li izraz u retku izmijenjen ili premješten.");
    expect([...html.matchAll(/<code>(.*?)<\/code>/g)].map(m => m[1])).toEqual(["x", "y", "y", "x"]);
  }
});

it("distinguishes a box's inline slots from separate lists of observations", () => {
  const box = (tex: string, index = 0) => [{ type: "box", id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", kind: "definition",
    children: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"].map((id, i) => ({
      type: "paragraph", id, children: [text("A "), ...(index === i ? [{ type: "inlineFormula", tex }] : [])],
    })) }];
  for (const open of [true, false]) {
    const paired = status(box("x"), box("y"), open);
    expect(paired).toContain(compareMessages.inlineSlots);
    expect([...paired.matchAll(/<code>(.*?)<\/code>/g)].map(m => m[1])).toEqual(["x", "y"]);
    const moved = status(box("x"), box("y", 1), open, true);
    expect(moved).toContain(compareMessages.unpaired);
    expect(moved).not.toContain(compareMessages.inlineSlots);
    expect(moved).toContain("<dt>Ranija verzija</dt><dd><ul><li><code>y</code></li></ul></dd>");
    expect(moved).toContain("<dt>Kasnija verzija</dt><dd><ul><li><code>x</code></li></ul></dd>");
  }
});
