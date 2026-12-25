import { describe, expect, it } from "vitest";

import { nodeText, replayBlockWith, replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3, DocumentNodeV4 } from "@/domain/document";

import { mergeVersions } from "./merge-versions";

const block = (id: string, text: string, type = "paragraph") =>
  ({ id, type, ...(type === "heading" && { level: 1 }), children: [{ type: "text", text, marks: [] }] }) as unknown as DocumentNodeV3;

/** The sheet as text: [-removed-] and [+added+]. */
function read(before: DocumentNodeV3[], after: DocumentNodeV3[]) {
  const { nodes, marks } = mergeVersions(before, after);
  return nodes.map((node) => {
    const text = nodeText(node);
    let at = 0;
    let out = "";
    for (const { from, to, kind } of marks.get(node.id) ?? []) {
      expect(from).toBeGreaterThanOrEqual(at);
      const sign = kind === "added" ? "+" : "-";
      out += `${text.slice(at, from)}[${sign}${text.slice(from, to)}${sign}]`;
      at = to;
    }
    return out + text.slice(at);
  });
}

describe("two versions of a work on one sheet", () => {
  it("leaves an unchanged work as it is", () => {
    const work = [block("a", "Vrtovi u gradu.")];
    expect(mergeVersions(work, [block("a", "Vrtovi u gradu.")])).toMatchObject({ nodes: work, marks: new Map(), gone: new Set() });
  });

  it("puts removed words back before what stands in their place", () => {
    expect(read([block("a", "Stari vrtovi u gradu rastu brzo.")], [block("a", "Novi vrtovi u gradu rastu.")]))
      .toEqual(["[-Stari-][+Novi+] vrtovi u gradu rastu[- brzo-]."]);
  });

  it("shows a word changed inside whole", () => {
    expect(read([block("a", "Okupljaju susjede i grad.")], [block("a", "Okupljaju stanovnike i grad.")]))
      .toEqual(["Okupljaju [-susjede-][+stanovnike+] i grad."]);
    expect(read([block("a", "Okupljaju susjede i grad.")], [block("a", "Okupljaju stanovnike i gradove.")]))
      .toEqual(["Okupljaju [-susjede-][+stanovnike+] i [-grad-][+gradove+]."]);
  });

  it("shows a removed paragraph where it stood, also at the start and at the end", () => {
    const kept = block("b", "Ostaje isto.");
    const work = [block("a", "Prvi odlomak rada."), kept, block("c", "Zadnji odlomak rada.")];
    expect(read(work, [kept])).toEqual(["[-Prvi odlomak rada.-]", "Ostaje isto.", "[-Zadnji odlomak rada.-]"]);
    expect([...mergeVersions(work, [kept]).gone]).toEqual(["a", "c"]);
  });

  it("does not call text removed that went on in another paragraph", () => {
    expect(read([block("a", "Prva rečenica rada. "), block("b", "Druga rečenica rada.")], [block("a", "Prva rečenica rada. Druga rečenica rada.")]))
      .toEqual(["Prva rečenica rada. Druga rečenica rada."]);
    expect(read([block("a", "Prva rečenica rada. Druga rečenica rada.")], [block("a", "Prva rečenica rada."), block("b", "Druga rečenica rada.")]).join(""))
      .toContain("Druga rečenica rada.");
  });

  it("shows a paragraph that lost all its text, and one that came to an empty place", () => {
    const empty = { ...block("a", ""), children: [] } as unknown as DocumentNodeV3;
    expect(read([block("a", "Tekst odlomka.")], [empty])).toEqual(["[-Tekst odlomka.-]"]);
    expect(read([empty], [block("a", "Tekst odlomka.")])).toEqual(["[+Tekst odlomka.+]"]);
  });

  it("keeps what is not text in its place, and cuts the richer copy of the block alike", () => {
    const children = [{ type: "text", text: "Prije ", marks: [] }, { type: "text", text: "", marks: [] }, { type: "text", text: " poslije.", marks: ["bold"] }];
    const rich = { id: "a", type: "paragraph", children: [children[0], { type: "inlineFormula", tex: "x" }, children[2]] } as unknown as DocumentNodeV4;
    const node = replayBlockWith(block("a", ""), children as unknown as DocumentNodeV3["children"], rich);
    const { nodes } = mergeVersions([block("a", "Prije njega  poslije svega.")], [node]);
    const drawn = replayRichBlock(nodes[0]!) as unknown as { children: { type: string; text?: string }[] };
    expect(drawn.children.map((child) => child.text ?? child.type).join("|")).toMatch(/inlineFormula/);
    expect(drawn.children.length).toBe(nodes[0]!.children.length);
    drawn.children.forEach((child, i) => { if (child.type === "text") expect(nodes[0]!.children[i]).toMatchObject({ text: child.text }); });
    expect(nodeText(nodes[0]!)).toContain("svega");
  });
});

describe("a rewritten sentence", () => {
  it("reads as the old words and then the new ones, not word by word", () => {
    expect(read([block("a", "Uvod pita što održava takav prostor nakon prve godine rada.")], [block("a", "Uvod pita zašto neki vrtovi opstaju rada.")]))
      .toEqual(["Uvod pita [-što održava takav prostor nakon prve godine-][+zašto neki vrtovi opstaju+] rada."]);
    // The words that stayed by chance, "i" and "u", do not part the two sentences.
    expect(read([block("a", "Rad opisuje male gradske vrtove i njihove stare susjede u središtu grada.")], [block("a", "Rad mjeri koliko često i zašto ljudi dolaze u nove parkove.")]))
      .toEqual(["Rad [-opisuje male gradske vrtove i njihove stare susjede u središtu grada-][+mjeri koliko često i zašto ljudi dolaze u nove parkove+]."]);
  });

  it("keeps small corrections apart, and a citation that stayed in its place", () => {
    expect(read([block("a", "Stari vrtovi okupljaju ljude.")], [block("a", "Novi vrtovi privlače ljude.")])).toEqual(["[-Stari-][+Novi+] vrtovi [-okupljaju-][+privlače+] ljude."]);
    const kept = mergeVersions([paragraph("a", text("Vrtovi rastu "), citation("s"), text(" brzo danas."))], [paragraph("a", text("Parkovi stoje "), citation("s"), text(" mirno sutra."))]);
    const [first, last] = kept.nodes[0]!.children.map((child) => (child.type === "text" ? child.text : "|")).join("").split("|");
    expect([first, last]).toEqual(["Vrtovi rastuParkovi stoje ", " brzo danasmirno sutra."]);
  });

  it("holds both versions whole, whatever was changed", () => {
    const words = "vrt i u grad ljudi, rastu. na takav prostor zašto\nneki".split(" ");
    let at = 7;
    const next = (n: number) => (at = (at * 48271) % 2147483647) % n;
    for (let round = 0; round < 400; round++) {
      const before = Array.from({ length: 1 + next(16) }, () => words[next(words.length)]!);
      const after = before.flatMap((word) => [[word], [word], [], [words[next(words.length)]!], [word, words[next(words.length)]!]][next(5)]!);
      const { nodes, marks } = mergeVersions([block("a", before.join(" "))], [block("a", after.join(" "))]);
      const shown = nodeText(nodes[0]!);
      const without = (kind: string) => (marks.get("a") ?? []).filter((range) => range.kind === kind).reduceRight((rest, { from, to }) => rest.slice(0, from) + rest.slice(to), shown);
      expect([without("added"), without("removed")]).toEqual([before.join(" "), after.join(" ")]);
    }
  });
});

/** A block of the newest schema as the sheet reads it: the richer copy beside the plain one. */
const richBlock = (rich: Record<string, unknown>, children: unknown[] = []) =>
  replayBlockWith({ id: rich.id, type: "paragraph", children } as unknown as DocumentNodeV3, children as DocumentNodeV3["children"], rich as unknown as DocumentNodeV4);
const table = (id: string, cell: string) => richBlock({ id, type: "table", header: true, rows: [["Kvart"], [cell]] });
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const citation = (sourceId: string, locator?: string) => ({ type: "citation", sourceId, ...(locator !== undefined && { locator }) });
const note = (words: string) => ({ type: "footnote", text: words });
const paragraph = (id: string, ...children: object[]) => ({ id, type: "paragraph", children }) as unknown as DocumentNodeV3;

/** The atoms of a block, in order, with what happened to each. */
const atomsIn = (before: DocumentNodeV3[], after: DocumentNodeV3[]) => {
  const { nodes, atoms } = mergeVersions(before, after);
  return nodes.flatMap((node) => node.children.map((child, i) => [child.type, atoms.get(node.id)?.get(i) ?? "same"] as const).filter(([type]) => type !== "text").map(([type, kind]) => `${type} ${kind}`));
};

describe("what changed without a word of the text", () => {
  it("puts a removed table back where it stood, and marks an added and a changed one", () => {
    const kept = block("a", "Ostaje isto.");
    const removed = mergeVersions([kept, table("t", "Centar"), block("b", "Kraj rada.")], [kept, block("b", "Kraj rada.")]);
    expect(removed.nodes.map(({ id }) => id)).toEqual(["a", "t", "b"]);
    expect([...removed.gone]).toEqual(["t"]);
    expect([...removed.blocks]).toEqual([["t", "removed"]]);
    expect(replayRichBlock(removed.nodes[1]!)).toMatchObject({ type: "table" });
    expect([...mergeVersions([kept], [kept, table("t", "Centar")]).blocks]).toEqual([["t", "added"]]);
    expect([...mergeVersions([table("t", "Centar")], [table("t", "Sjever")]).blocks]).toEqual([["t", "changed"]]);
  });

  it("finds no difference in the same table under another id, or in what is only not set", () => {
    const moved = mergeVersions([table("t", "Centar")], [table("u", "Centar")]);
    expect([moved.blocks.size, moved.gone.size, moved.nodes.length]).toEqual([0, 0, 1]);
    expect(mergeVersions([richBlock({ id: "f", type: "formula", tex: "x" })], [richBlock({ type: "formula", caption: null, tex: "x", id: "f" })]).blocks.size).toBe(0);
    expect(atomsIn([paragraph("a", text("Tvrdnja"), citation("s"))], [paragraph("a", text("Tvrdnja"), citation("s", ""))])).toEqual(["citation same"]);
  });

  it("calls a paragraph that became a heading changed", () => {
    expect([...mergeVersions([block("a", "Metode")], [block("a", "Metode", "heading")]).blocks]).toEqual([["a", "changed"]]);
  });

  it("strikes a removed citation where it stood and marks the one in its place", () => {
    const before = [paragraph("a", text("Prva tvrdnja "), citation("s"), text(". Druga tvrdnja."))];
    const { nodes, atoms, marks } = mergeVersions(before, [paragraph("a", text("Prva tvrdnja . Druga tvrdnja."))]);
    expect(nodes[0]!.children.map((child) => (child.type === "text" ? child.text : child.type))).toEqual(["Prva tvrdnja ", "citation", ". Druga tvrdnja."]);
    expect([...atoms.get("a")!]).toEqual([[1, "removed"]]);
    expect(marks.size).toBe(0);
    expect(atomsIn(before, [paragraph("a", text("Prva tvrdnja "), citation("s", "12"), text(". Druga tvrdnja."))]).sort()).toEqual(["citation added", "citation removed"]);
  });

  it("of two equal citations marks the one that is gone, or the one that came", () => {
    const both = paragraph("a", text("Prva "), citation("s"), text(". Druga "), citation("s"), text("."));
    const second = paragraph("a", text("Prva . Druga "), citation("s"), text("."));
    const first = paragraph("a", text("Prva "), citation("s"), text(". Druga ."));
    const alone = paragraph("a", text("Druga "), citation("s"), text("."));
    expect(atomsIn([both], [second])).toEqual(["citation removed", "citation same"]);
    expect(atomsIn([both], [first])).toEqual(["citation same", "citation removed"]);
    expect(atomsIn([both], [alone])).toEqual(["citation removed", "citation same"]);
    expect(atomsIn([second], [both])).toEqual(["citation added", "citation same"]);
    expect(atomsIn([alone], [both])).toEqual(["citation added", "citation same"]);
  });

  it("of two equal notes in two paragraphs takes the one whose text went on for the moved one", () => {
    const work = [paragraph("a", text("Ovaj odlomak nestaje cijeli."), note("Vidi prilog.")), block("m", "Ostaje isto."),
      paragraph("b", text("Prva rečenica rada. "), text("Druga rečenica rada."), note("Vidi prilog."))];
    const later = [block("m", "Ostaje isto."), paragraph("b", text("Prva rečenica rada. ")), paragraph("c", text("Druga rečenica rada."), note("Vidi prilog."))];
    expect([...mergeVersions(work, later).atoms].map(([id, kinds]) => [id, [...kinds.values()]])).toEqual([["a", ["removed"]]]);
  });

  it("keeps what is gone on its side of a citation that stayed", () => {
    const shown = (before: DocumentNodeV3, after: DocumentNodeV3) => mergeVersions([before], [after]).nodes[0]!.children.map((child) => (child.type === "text" ? child.text : (child as { sourceId: string }).sourceId)).join("|");
    expect(shown(paragraph("a", text("Rastu"), citation("K"), text(" u gradu.")), paragraph("a", citation("K"), text("Cvatu u gradu.")))).toBe("Rastu|K|Cvatu u gradu.");
    expect(shown(paragraph("a", citation("A"), citation("B"), text("Vrtovi.")), paragraph("a", citation("B"), text("Parkovi.")))).toMatch(/^A\|B\|/);
    expect(shown(paragraph("a", text("Vrtovi rastu."), citation("A"), citation("B")), paragraph("a", text("Vrtovi rastu."), citation("A")))).toBe("Vrtovi rastu.|A|B");
  });

  it("puts every removed citation back among the words it stood between, and keeps the later version exact", () => {
    const words = "vrt i u grad ljudi rastu na takav prostor zašto neki".split(" ");
    let at = 7;
    const next = (n: number) => (at = (at * 48271) % 2147483647) % n;
    const node = (parts: string[]) => paragraph("a", ...parts.map((part) => (part.startsWith("#") ? citation(part) : text(`${part} `))));
    const plain = (parts: string[]) => parts.join("").replaceAll(" ", "");
    for (let round = 0; round < 1000; round++) {
      let id = 0;
      const before = Array.from({ length: 2 + next(12) }, () => (next(4) === 0 ? `#${id++};` : words[next(words.length)]!));
      const after = before.flatMap((part) => [[part], [part], [], [part.startsWith("#") ? `#${id++};` : words[next(words.length)]!], [part, words[next(words.length)]!]][next(5)]!);
      const { nodes, marks, atoms } = mergeVersions([node(before)], [node(after)]);
      const without = (kind: string) => {
        let start = 0;
        return nodes[0]!.children.map((child, i) => {
          if (child.type !== "text") return atoms.get("a")?.get(i) === kind ? "" : (child as { sourceId: string }).sourceId;
          const from = start;
          start += child.text.length;
          return [...child.text].filter((_, n) => !(marks.get("a") ?? []).some((mark) => mark.kind === kind && mark.from <= from + n && from + n < mark.to)).join("");
        });
      };
      expect(plain(without("removed"))).toBe(plain(after));
      // A citation that stayed stands where the later version has it.
      const stayed = new Set(after);
      const moved = (parts: string[]) => plain(parts.filter((part) => !(part.startsWith("#") && stayed.has(part))));
      expect(moved(without("added"))).toBe(moved(before));
    }
  });

  it("keeps a note inside removed words, and the words around it as they were", () => {
    const { nodes, atoms, marks } = mergeVersions(
      [paragraph("a", text("Vrtovi rastu brzo"), note("Vidi prilog."), text(" i lijepo u gradu."))], [paragraph("a", text("Vrtovi rastu u gradu."))]);
    expect(nodeText(nodes[0]!)).toBe("Vrtovi rastu brzo i lijepo u gradu.");
    const at = nodes[0]!.children.findIndex(({ type }) => type === "footnote");
    expect(nodes[0]!.children.slice(0, at).map((child) => (child as { text: string }).text).join("")).toBe("Vrtovi rastu brzo");
    expect([...atoms.get("a")!]).toEqual([[at, "removed"]]);
    expect(marks.get("a")!.map(({ from, to, kind }) => [nodeText(nodes[0]!).slice(from, to).trim(), kind])).toEqual([["brzo i lijepo", "removed"]]);
  });

  it("shows a removed paragraph with its note, and does not call a note removed that went on elsewhere", () => {
    const kept = block("b", "Ostaje isto.");
    expect(atomsIn([paragraph("a", text("Tvrdnja"), note("Vidi prilog.")), kept], [kept])).toEqual(["footnote removed"]);
    expect(atomsIn([paragraph("a", note("Vidi prilog.")), kept], [kept])).toEqual(["footnote removed"]);
    expect(atomsIn([paragraph("a", text("Prva rečenica rada. "), text("Druga rečenica rada."), note("Vidi prilog."))],
      [paragraph("a", text("Prva rečenica rada. ")), paragraph("c", text("Druga rečenica rada."), note("Vidi prilog."))])).toEqual(["footnote same"]);
  });

  it("strikes a removed formula in the richer copy of the block too", () => {
    const formula = { type: "inlineFormula", tex: "x" };
    const before = richBlock({ id: "a", type: "paragraph", children: [text("Neka je "), formula, text(" broj.")] }, [text("Neka je "), text(""), text(" broj.")]);
    const after = richBlock({ id: "a", type: "paragraph", children: [text("Neka je  broj.")] }, [text("Neka je  broj.")]);
    const { nodes, atoms } = mergeVersions([before], [after]);
    const drawn = (replayRichBlock(nodes[0]!) as unknown as { children: { type: string }[] }).children;
    expect(drawn[[...atoms.get("a")!.keys()][0]!]).toMatchObject(formula);
    expect(drawn.length).toBe(nodes[0]!.children.length);
  });
});

describe("the same words in another look", () => {
  const bold = (value: string) => ({ type: "text", text: value, marks: ["bold"] });
  const changes = (before: DocumentNodeV3, after: DocumentNodeV3) => [...mergeVersions([before], [after]).blocks.values()];

  it("says that the look changed, also beside changed words", () => {
    expect(changes(paragraph("a", text("Vrtovi u gradu.")), paragraph("a", text("Vrtovi u "), bold("gradu"), text(".")))).toEqual(["formatted"]);
    expect(changes(paragraph("a", text("Vrtovi u gradu rastu.")), paragraph("a", bold("Vrtovi"), text(" u selu rastu.")))).toEqual(["formatted"]);
  });

  it("is silent when only the runs, a space or the changed words differ", () => {
    expect(changes(paragraph("a", bold("Vrtovi u gradu.")), paragraph("a", bold("Vrtovi "), bold("u gradu.")))).toEqual([]);
    expect(changes(paragraph("a", text("Vrtovi u gradu.")), paragraph("a", text("Vrtovi"), bold(" "), text("u gradu.")))).toEqual([]);
    expect(changes(paragraph("a", text("Vrtovi u gradu.")), paragraph("a", text("Vrtovi u gradu. "), bold("Novo.")))).toEqual([]);
  });
});
