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
