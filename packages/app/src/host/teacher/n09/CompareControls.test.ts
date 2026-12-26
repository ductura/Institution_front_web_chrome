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

function status(before: object[], after: object[], open = false, firstLater = false, gap = false, level?: string | null) {
  const nodes = (content: object[]) => replayBlocks(canonicalToTiptapV4({ schemaVersion: 4, nodes: content, sources: [] } as never))!;
  const [a, b] = [nodes(before), nodes(after)];
  const chapters = chapterDifferences(a, b, comparePages(a, b));
  const ignore = () => undefined;
  return renderToStaticMarkup(createElement(CompareControls, {
    spans: [], first: null, second: null, firstLabel: "", secondLabel: "", onFirst: ignore, onSecond: ignore,
    chapters, chapter: open ? chapters[0]! : null, onChapter: ignore, onlyChanged: false, onOnlyChanged: ignore,
    coverChanged: false, firstLater, gap, level,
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
  expect(status([formula("x")], [formula("x")])).not.toContain("<summary>");
});

it("says how the changes between the two are known, or where to read it when they differ", () => {
  const same = [paragraph("Opis")];
  expect(status(same, same, false, false, false, "Vrsta dokaza: uvezeno.")).toContain("<p>Vrsta dokaza: uvezeno.</p>");
  expect(status(same, same, false, false, false, null)).toContain(compareMessages.levels);
  expect(status(same, same)).not.toContain("Vrsta dokaza");
});
