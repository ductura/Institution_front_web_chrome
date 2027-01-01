import { describe, expect, it } from "vitest";
import { createApi } from "@/client/api";
import { prepareDocxImport, reviewDocxImport, type DocxReview, type WholeImport } from "@/client/import";
import vectors from "@/client/migration-contract-vectors.generated.json";
import { heldContent, notHeld, wholeComments, wholeContent } from "./whole-import";
import { WHOLE_IDS, WHOLE_SOURCE, wholeBody, wholeContentOf, wholeReviewBody } from "./whole-import.fixture";

const given = (citations = false) => wholeContentOf(citations) as unknown as WholeImport["content"];
type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; marks?: { type: string }[]; text?: string };
const all = (list: Json[]): Json[] => list.flatMap((node) => [node, ...all(node.content ?? [])]);

describe("whole Word file for the editor", () => {
  it.each([false, true])("the invented file is one the contract allows, citations: %s", async (citations) => {
    const answering = (status: number, body: unknown) => createApi({ baseUrl: "https://primjer.test",
      fetchImpl: () => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) });
    const file = new File(["rad"], "rad.docx");
    expect(await prepareDocxImport("dokument-1", file, citations, answering(201, wholeBody(citations)))).toMatchObject({ kind: "prepared" });
    expect(await reviewDocxImport("dokument-1", file, answering(200, wholeReviewBody(citations)))).toMatchObject({ whole: true });
  });

  it("counts what the editor does not hold", () => {
    expect(notHeld(given() as unknown as DocxReview["content"])).toEqual([{ kind: "horizontalRule", count: 1 }, { kind: "tabStops", count: 1 }]);
    expect(notHeld({ schemaVersion: 5, sources: [], nodes: [] } as unknown as DocxReview["content"])).toEqual([]);
  });

  it("takes only that out and keeps the table, picture, formula, footnote and line break", () => {
    const held = heldContent(given())!;
    expect(held.nodes.map(({ type }) => type)).toEqual(["paragraph", "table", "image", "formula", "paragraph"]);
    expect(held.nodes[0]).not.toHaveProperty("layout");
    const { content } = wholeContent(held, new Map(), []);
    const nodes = all(content as Json[]);
    for (const type of ["table", "image", "formula", "footnote", "hardBreak"]) expect(nodes.filter((node) => node.type === type), type).toHaveLength(1);
    expect(nodes.filter((node) => node.type === "text").every(({ marks }) => marks!.some(({ type }) => type === "imported"))).toBe(true);
  });

  it("keeps the rest of the layout beside tab stops", () => {
    const content = wholeContentOf();
    Object.assign(content.nodes[0]!.layout!, { spaceAfter: 120 });
    expect(heldContent(content as unknown as WholeImport["content"])!.nodes[0]).toMatchObject({ layout: { spaceAfter: 120 } });
  });

  it("holds the server's own example, tabs included", () => {
    const { body } = vectors.find(({ name }) => name === "file-breaks-tabs-and-rule")!.response;
    const held = heldContent((body as unknown as WholeImport).content)!;
    expect(all(wholeContent(held, new Map(), []).content as Json[]).map(({ text }) => text).join("")).toBe("Prvi redakdrugi redakUvod\to rijekama\t3Tekst ispod crte.");
  });

  it("is null when nothing is left or the content is not a document", () => {
    const only = (nodes: unknown[]) => heldContent({ schemaVersion: 5, sources: [], nodes } as unknown as WholeImport["content"]);
    expect(only([{ type: "horizontalRule", id: WHOLE_IDS.rule }])).toBeNull();
    expect(only([{ type: "unknown", id: WHOLE_IDS.first }])).toBeNull();
  });

  it("points a citation at the source the student linked", () => {
    const { content } = wholeContent(heldContent(given(true))!, new Map([[WHOLE_SOURCE.id, "99999999-9999-4999-8999-999999999999"]]), []);
    expect(all(content as Json[]).find(({ type }) => type === "citation")!.attrs).toMatchObject({ sourceId: "99999999-9999-4999-8999-999999999999" });
  });

  it("places a comment by the block that was inserted, not by the one in the file", () => {
    const comments = [...wholeBody().comments, { nodeId: WHOLE_IDS.rule, quote: null, text: "Uz crtu.", shortened: false }] as unknown as WholeImport["comments"];
    expect(wholeComments(comments, heldContent(given())!).map(({ block }) => block)).toEqual([4, null]);
  });
});
