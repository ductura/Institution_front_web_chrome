import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";

import { revisionZeroDocumentV2, revisionZeroDocumentV3, revisionZeroDocumentV5 } from "../../document/revision-zero";
import type { EvidenceEventV3 } from "../evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../jcs";
import { removedRangeSha256WebCrypto } from "./edit-steps-v1-browser-replayer";
import { createBrowserAcademicReplayer } from "./edit-steps-versioned-browser-replayer";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const request = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const atom = { type: "footnote", text: "Sintetična bilješka" };
const citation = { type: "citation", sourceId: id, locator: "12", via: "Sintetični, 1973", rq: request };
const crossReference = { type: "crossReference", targetId: id };
const zero = revisionZeroDocumentV3() as unknown as JcsJsonValue;
const event = (...steps: EvidenceEventV3["steps"]): EvidenceEventV3 => ({
  sequence: 1, source: "editor", steps, beforeDocumentHash: "", afterDocumentHash: "",
});

describe("academic edit steps browser replay", () => {
  it("keeps v3 atoms and their attributes when a mark spans them", async () => {
    const replay = createBrowserAcademicReplayer(3);
    const doc = await replay.apply(replay.load(zero), event(
      { stepType: "replace", from: 1, to: 1, slice: { content: [atom, citation, crossReference, { type: "text", text: "Riječ" }] } },
      { stepType: "addMark", from: 1, to: 9, mark: { type: "bold" } },
    ));
    expect(replay.toCanonical(doc)).toMatchObject({ schemaVersion: 3, nodes: [{ children: [
      atom, citation, crossReference, { type: "text", text: "Riječ", marks: ["bold"] },
    ] }] });
  });

  it("requires the hash of the old atom including its attributes", async () => {
    const replay = createBrowserAcademicReplayer(3);
    const doc = await replay.apply(replay.load(zero), event(
      { stepType: "replace", from: 1, to: 1, slice: { content: [atom] } },
    ));
    const change = { stepType: "replace", from: 1, to: 2, slice: { content: [{ ...atom, text: "Nova bilješka" }] } };
    await expect(replay.apply(doc, event({ ...change, structure: true }))).rejects.toThrow();
    await expect(replay.apply(doc, event({ ...change, removedSha256: "1".repeat(64) }))).rejects.toThrow("removed_range_hash");
    const removedSha256 = await removedRangeSha256WebCrypto(doc, 1, 2);
    expect(replay.toCanonical(await replay.apply(doc, event({ ...change, removedSha256 })))).toMatchObject({
      nodes: [{ children: [{ type: "footnote", text: "Nova bilješka" }] }],
    });
  });

  it("selects the format from the work's document version", async () => {
    const v2 = createBrowserAcademicReplayer(2);
    const v3 = createBrowserAcademicReplayer(3);
    const zeroV2 = revisionZeroDocumentV2() as unknown as JcsJsonValue;
    expect(() => v2.load(zero)).toThrow("invalid_document");
    expect(() => v3.load(zeroV2)).toThrow("invalid_document");
    await expect(v2.apply(v2.load(zeroV2), event({
      stepType: "replace", from: 1, to: 1, slice: { content: [atom] },
    }))).rejects.toThrow();
  });
});

it.each(["bulletItem", "orderedItem"])("replays an older v5 %s without rewriting its fields", async type => {
  const replay = createBrowserAcademicReplayer(5);
  const start = replay.load(revisionZeroDocumentV5() as unknown as JcsJsonValue);
  const wrap = (extra: object) => event({
    stepType: "replaceAround", from: 0, to: 2, gapFrom: 1, gapTo: 1, insert: 1, structure: true,
    slice: { content: [{ type, attrs: { nodeId: start.firstChild!.attrs.nodeId, level: 1, ...extra } }] },
  });
  const legacy = wrap({});
  const original = structuredClone(legacy);
  const first = await replay.apply(start, legacy);
  expect(legacy).toEqual(original);
  expect(replay.toCanonical(first)).toEqual({ ...revisionZeroDocumentV5(),
    nodes: [{ id: start.firstChild!.attrs.nodeId, type, level: 1, children: [] }] });
  await expect(replay.apply(first, legacy)).rejects.toThrow("replace_around_unchanged");
  const split = event({
    stepType: "replace", from: 1, to: 1, structure: true,
    slice: { content: [
      { type, attrs: { nodeId: start.firstChild!.attrs.nodeId, level: 1 } },
      { type, attrs: { nodeId: null, level: 1 } },
    ], openStart: 1, openEnd: 1 },
  }, { stepType: "attr", pos: 2, attr: "nodeId", value: id });
  const divided = await replay.apply(first, split);
  expect(divided.childCount).toBe(2);
  expect(divided.lastChild!.attrs).toMatchObject({ nodeId: id, level: 1 });
  const extra = type === "bulletItem" ? { listStyle: "square" } : { listStyle: "upperLetterDot", start: 28 };
  const marked = await replay.apply(first, wrap(extra));
  expect(marked.firstChild!.attrs).toMatchObject(extra);
  await expect(replay.apply(marked, split)).rejects.toThrow("open_start_block");
  const plain = await replay.apply(marked, legacy);
  expect(replay.toCanonical(plain)).toEqual(replay.toCanonical(first));
  await expect(replay.apply(plain, wrap({ listStyle: "unsupported" }))).rejects.toThrow();
});

it("replays the layout of a paragraph and still reads a change hashed before layout existed", async () => {
  const replay = createBrowserAcademicReplayer(5);
  const start = replay.load(revisionZeroDocumentV5() as unknown as JcsJsonValue);
  const nodeId = start.firstChild!.attrs.nodeId;
  const written = await replay.apply(start, event({ stepType: "replace", from: 1, to: 1, slice: { content: [{ type: "text", text: "Riječ" }] } }));
  const wrap = (layout: object | null) => event({
    stepType: "replaceAround", from: 0, to: written.content.size, gapFrom: 1, gapTo: 6, insert: 1, structure: true,
    slice: { content: [{ type: "paragraph", attrs: { nodeId, variantGroup: null, align: null, indent: null, layout: layout as JcsJsonValue } }] },
  });
  const spaced = await replay.apply(written, wrap({ lineSpacing: 150 }));
  expect(replay.toCanonical(spaced)).toMatchObject({ nodes: [{ layout: { lineSpacing: 150 } }] });
  expect(replay.toCanonical(await replay.apply(spaced, wrap(null)))).toEqual(replay.toCanonical(written));
  await expect(replay.apply(written, wrap({ lineSpacing: 5 }))).rejects.toThrow("invalid_value");

  // A client from before §2.18 signed the removed blocks without `layout` anywhere, and so without the fields of §2.21 and §2.24.
  const attrs = { nodeId, variantGroup: null, align: null, indent: null };
  const two = await replay.apply(written, event({ stepType: "replace", from: 6, to: 6, structure: true,
    slice: { content: [{ type: "paragraph", attrs }, { type: "paragraph", attrs: { ...attrs, nodeId: null } }], openStart: 1, openEnd: 1 },
  }, { stepType: "attr", pos: 7, attr: "nodeId", value: id }));
  const older = structuredClone(two.slice(7, two.content.size).toJSON()) as { content: { attrs: Record<string, unknown> }[] };
  for (const node of older.content) { delete node.attrs.layout; delete node.attrs.definition; delete node.attrs.style; }
  const removedSha256 = createHash("sha256").update(canonicalizeJcs(older as unknown as JcsJsonValue)).digest("hex");
  const removed = await replay.apply(two, event({ stepType: "replace", from: 7, to: two.content.size, removedSha256 }));
  expect(replay.toCanonical(removed)).toEqual(replay.toCanonical(written));
});

it("replays the styles of a v5 work, set, replaced and removed against the old list's hash", async () => {
  const STYLE = "77777777-7777-4777-8777-000000000001";
  const styles = (name: string) => [{ align: "center", id: STYLE, name }];
  const hashOf = (value: unknown) => createHash("sha256").update(canonicalizeJcs(value as JcsJsonValue)).digest("hex");
  const set = (next: unknown, old?: unknown) => event({
    stepType: "paragraphStylesSet",
    ...(next === null ? {} : { paragraphStyles: next }),
    ...(old === undefined ? {} : { removedSha256: hashOf(old) }),
  } as unknown as EvidenceEventV3["steps"][number]);
  const replay = createBrowserAcademicReplayer(5);
  const zeroV5 = revisionZeroDocumentV5() as unknown as JcsJsonValue;
  const first = styles("Istaknuto");
  const second = styles("Naglaseno");
  const one = await replay.apply(replay.load(zeroV5), set(first));
  expect(replay.toCanonical(one)).toMatchObject({ paragraphStyles: first });
  await expect(replay.apply(one, set(second))).rejects.toThrow("invalid_paragraph_styles_change");
  await expect(replay.apply(one, set(second, second))).rejects.toThrow("removed_range_hash");
  await expect(replay.apply(one, set(first, first))).rejects.toThrow("step_changes_nothing");
  const two = await replay.apply(one, set(second, first));
  expect(replay.toCanonical(replay.load(replay.toCanonical(two)))).toEqual(replay.toCanonical(two));
  // Back to the bytes of a work that never had one.
  expect(canonicalizeJcs(replay.toCanonical(await replay.apply(two, set(null, second))))).toBe(canonicalizeJcs(zeroV5));
});

it("signs a removed paragraph that names a style with its style, never without", async () => {
  const STYLE = "77777777-7777-4777-8777-000000000001";
  const replay = createBrowserAcademicReplayer(5);
  const styled = replay.load({ ...revisionZeroDocumentV5(),
    nodes: [{ type: "paragraph", id: "11111111-1111-4111-8111-111111111111", style: STYLE, children: [{ type: "text", text: "Riječ", marks: [] }] },
      { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [] }] } as unknown as JcsJsonValue);
  expect(replay.toCanonical(styled)).toMatchObject({ nodes: [{ style: STYLE }, {}] });
  const first = styled.firstChild!.nodeSize;
  const range = structuredClone(styled.slice(0, first).toJSON()) as { content: { attrs: Record<string, unknown> }[] };
  for (const node of range.content) delete node.attrs.style;
  const without = createHash("sha256").update(canonicalizeJcs(range as unknown as JcsJsonValue)).digest("hex");
  const removal = (removedSha256: string) => event({ stepType: "replace", from: 0, to: first, removedSha256 });
  await expect(replay.apply(styled, removal(without))).rejects.toThrow("removed_range_hash");
  const signed = await removedRangeSha256WebCrypto(styled, 0, first);
  expect((await replay.apply(styled, removal(signed))).textContent).toBe("");
});
