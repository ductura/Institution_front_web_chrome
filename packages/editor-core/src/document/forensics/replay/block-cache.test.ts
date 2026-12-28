import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

import * as pmModel from "@tiptap/pm/model";
import type { Node as PmNode } from "@tiptap/pm/model";
import ts from "typescript";
import { describe, expect, it } from "vitest";

import * as jcs from "../jcs";
import type { JcsJsonValue } from "../jcs";
import * as blockCache from "./block-cache";
import { errorOf, eventOf, newId, REPLAYERS, STARTS, VERSIONS } from "./random-edits.fixture";

const sha256 = (text: string | Uint8Array) => createHash("sha256").update(text).digest("hex");

/**
 * REPRO-BRZINA-WEB: what a replay keeps about blocks may change nothing but the time. Synthetic only.
 */

const { canonicalizeJcs } = jcs;
type Cache = Pick<typeof blockCache, "blockwiseBytes" | "settleBlocks">;

const decoder = new TextDecoder();
const outcome = (run: () => string): string => {
  try {
    return run();
  } catch (error) {
    return `refused ${errorOf(error)}`;
  }
};

type RecordedWork = {
  version: number;
  start: JcsJsonValue;
  startSha256: string;
  /** Each event with what the code before this change answered: a hash or a refusal. */
  events: { steps: unknown[]; sha256?: string; error?: string }[];
};
const { works } = JSON.parse(readFileSync(new URL("./recorded-works.json", import.meta.url), "utf8")) as { works: RecordedWork[] };

describe("works recorded by the code before the kept blocks", () => {
  it("holds two works of every version, with accepted and refused events", () => {
    for (const version of VERSIONS) {
      const events = works.filter((work) => work.version === version).map((work) => work.events);
      expect(events.map((list) => list.length)).toEqual([30, 30]);
      expect(events.flat().filter((event) => event.sha256).length).toBeGreaterThanOrEqual(30);
      expect(events.flat().filter((event) => event.error).length).toBeGreaterThanOrEqual(5);
    }
  });

  it.each(works.map((work, index) => [`${index} (v${work.version})`, work] as const))("work %s: same hash and same refusal after every event", async (_, work) => {
    const replayer = REPLAYERS[work.version]!;
    const bytes = blockCache.blockwiseBytes(replayer.toCanonical);
    let doc = replayer.load(work.start);
    expect(sha256(bytes(doc))).toBe(work.startSha256);
    for (const { steps, ...recorded } of work.events) {
      let answer: { sha256: string } | { error: string };
      try {
        const after = await replayer.apply(doc, eventOf(steps));
        answer = { sha256: sha256(bytes(after)) };
        doc = after;
      } catch (error) {
        answer = { error: errorOf(error) };
      }
      expect(answer).toEqual(recorded);
    }
  });
});

const withBlocks = (doc: PmNode, blocks: readonly PmNode[]) => doc.type.create(doc.attrs, blocks);
const blocksOf = (doc: PmNode) => Array.from({ length: doc.childCount }, (_, i) => doc.child(i));
const paragraph = (doc: PmNode, nodeId: string | null, text = "") =>
  doc.type.schema.nodes.paragraph!.create({ nodeId }, text ? doc.type.schema.text(text) : null);
/** The start with the most kinds of blocks; in v4 and v5 it has a box with paragraphs of their own. */
const richest = (version: number) => [...STARTS[version]!].sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)
  .find((start) => version < 4 || JSON.stringify(start).includes('"box"'))!;

/** Documents one step away from `doc`, whose blocks are all kept: name, document, and whether it is a valid one. */
function neighbours(version: number, doc: PmNode): [string, PmNode, boolean][] {
  const blocks = blocksOf(doc);
  const first = blocks[0]!;
  const lettered = "abcdefab-cdef-4abc-8def-abcdefabcdef";
  const states: [string, PmNode, boolean][] = [
    ["the same document", doc, true],
    ["its blocks in another order", withBlocks(doc, [...blocks].reverse()), true],
    ["one block fewer", withBlocks(doc, blocks.slice(1)), true],
    ["other text under the same id", withBlocks(doc, [paragraph(doc, first.attrs.nodeId as string, "Drugi tekst"), ...blocks.slice(1)]), true],
    ["the same block twice", withBlocks(doc, [...blocks, first]), false],
    ["a new block with an id that is there", withBlocks(doc, [...blocks, paragraph(doc, first.attrs.nodeId as string)]), false],
    ["the same id in other letters", withBlocks(doc, [...blocks, paragraph(doc, lettered), paragraph(doc, lettered.toUpperCase())]), false],
    ["a block without an id", withBlocks(doc, [...blocks, paragraph(doc, null)]), false],
    ["no block at all", withBlocks(doc, []), false],
  ];
  if (version >= 2) {
    const sources = doc.attrs.sources as readonly { id: string }[];
    const source = { id: newId(7), authors: [{ kind: "person", family: "Prezime", given: "Ime" }], year: 2020, title: "Izvor", type: "book", place: "Zagreb", publisher: "Nakladnik" };
    const withSources = (next: readonly unknown[]) => doc.type.create({ ...doc.attrs, sources: next }, doc.content);
    states.push(
      ["one more source and no other change", withSources([...sources, source]), true],
      ["the same source twice", withSources([...sources, source, source]), false],
      ["a source with an unknown field", withSources([{ ...source, ocjena: 1 }]), false],
      ["a source that is not one", withSources(["izvor"]), false],
    );
  }
  if (version >= 4) {
    const box = blocks.find((block) => block.type.name === "box")!;
    const inside = box.child(0).attrs.nodeId as string;
    const twin = box.type.create({ ...box.attrs, nodeId: newId(8) }, box.content);
    const withCover = (cover: unknown) => doc.type.create({ ...doc.attrs, cover }, doc.content);
    states.push(
      ["the id of a block inside a box, at the top", withBlocks(doc, [...blocks, paragraph(doc, inside)]), false],
      ["two boxes with the same blocks inside", withBlocks(doc, [...blocks, twin]), false],
      ["a cover that is not one", withCover({ naslov: 1 }), false],
      ["a cover of the wrong kind", withCover("naslovnica"), false],
    );
    if (doc.attrs.cover) states.push(["no cover and no other change", withCover(null), true]);
  }
  return states;
}

/** The neighbours for which `cache` answers otherwise than the whole path. */
function differences(cache: Cache, version: number): string[] {
  const replayer = REPLAYERS[version]!;
  const doc = replayer.load(richest(version));
  const bytes = cache.blockwiseBytes(replayer.toCanonical);
  bytes(doc);
  return neighbours(version, doc)
    // Twice: a refusal must leave nothing kept that a second look would accept.
    .filter(([, state]) => [1, 2].some(() => outcome(() => decoder.decode(bytes(state))) !== outcome(() => canonicalizeJcs(replayer.toCanonical(state)))))
    .map(([name]) => name);
}

/** Documents a step could leave that `check()` refuses, each beside blocks that are already settled. */
function unchecked(doc: PmNode): PmNode[] {
  const { heading, paragraph: p } = doc.type.schema.nodes;
  const bad = heading!.create({ nodeId: newId(9), level: 2 }, p!.create({ nodeId: newId(10) }));
  return [withBlocks(doc, [...blocksOf(doc), bad]), withBlocks(doc, [bad, ...blocksOf(doc)]), withBlocks(doc, []), withBlocks(doc, [...blocksOf(doc), doc.type.schema.text("goli tekst")])];
}

function settleDifferences(cache: Cache, version: number): number {
  const doc = REPLAYERS[version]!.load(richest(version));
  cache.settleBlocks(doc);
  const answer = (run: () => unknown) => outcome(() => (run(), "accepted"));
  return unchecked(doc).filter((state) => [1, 2].some(() => answer(() => cache.settleBlocks(state)) !== answer(() => state.check()))).length;
}

describe.each(VERSIONS)("v%i: what looks past one block is read again for every document", (version) => {
  it("gives the bytes and the refusals of the whole path", () => {
    expect(differences(blockCache, version)).toEqual([]);
    expect(settleDifferences(blockCache, version)).toBe(0);
  });

  it("compares with documents that are valid and documents that are not", () => {
    const replayer = REPLAYERS[version]!;
    const doc = replayer.load(richest(version));
    for (const [name, state, valid] of neighbours(version, doc)) {
      expect([name, !outcome(() => canonicalizeJcs(replayer.toCanonical(state))).startsWith("refused")]).toEqual([name, valid]);
    }
    for (const state of unchecked(doc)) expect(() => state.check()).toThrow();
  });

  it("reads a block that did not change only once", () => {
    const replayer = REPLAYERS[version]!;
    const doc = replayer.load(richest(version));
    let read = 0;
    const bytes = blockCache.blockwiseBytes((state) => (read += state.childCount, replayer.toCanonical(state)));
    bytes(doc);
    // Each block, and the one paragraph that stands in for them around the sources and the cover.
    expect(read).toBe(doc.childCount + 1);
    bytes(withBlocks(doc, [...blocksOf(doc), paragraph(doc, newId(11), "Novi")]));
    expect(read).toBe(doc.childCount + 3);
  });
});

/** The depths at which `cache` answers otherwise than the whole path, for a value nested in every block or in a field beside them. */
function depthDifferences(cache: Cache): string[] {
  const replayer = REPLAYERS[4]!;
  const doc = replayer.load(richest(4));
  const nested = (depth: number) => JSON.parse("[".repeat(depth) + "]".repeat(depth)) as JcsJsonValue;
  const found: string[] = [];
  const answers = { block: new Set<string>(), field: new Set<string>() };
  for (const place of ["block", "field"] as const) {
    for (let depth = jcs.MAX_JCS_DEPTH - 6; depth <= jcs.MAX_JCS_DEPTH + 1; depth++) {
      const deep = (state: PmNode): JcsJsonValue => {
        const canonical = replayer.toCanonical(state) as { nodes: { [key: string]: JcsJsonValue }[] };
        return place === "field" ? { ...canonical, sources: nested(depth) } : { ...canonical, nodes: canonical.nodes.map((node) => ({ ...node, deep: nested(depth) })) };
      };
      const expected = outcome(() => canonicalizeJcs(deep(doc)));
      answers[place].add(expected.startsWith("refused") ? "refused" : "accepted");
      const bytes = cache.blockwiseBytes(deep);
      if ([1, 2].some(() => outcome(() => decoder.decode(bytes(doc))) !== expected)) found.push(`${place} ${depth}`);
    }
    expect(answers[place].size).toBe(2);
  }
  return found;
}

describe("the JCS depth limit", () => {
  it("falls at the same depth as in the whole document, in a block and beside the blocks", () => {
    expect(depthDifferences(blockCache)).toEqual([]);
  });
});

describe("a step of the sources or the cover", () => {
  // Neither has ever run ProseMirror's check, so the kept blocks must not bring it in and refuse a record accepted before.
  it.each([
    [2, "sourceSet"], [3, "sourceSet"], [4, "sourceSet"], [5, "sourceSet"], [4, "coverSet"], [5, "coverSet"],
  ] as const)("v%i %s: does not check the blocks", async (version, stepType) => {
    const replayer = REPLAYERS[version]!;
    const loaded = replayer.load(richest(version));
    const [doc] = unchecked(loaded);
    const source = { id: newId(7), authors: [{ kind: "person", family: "Prezime", given: "Ime" }], year: 2020, title: "Izvor", type: "book", place: "Zagreb", publisher: "Nakladnik" };
    const old = loaded.attrs.cover as JcsJsonValue | undefined;
    const cover = (REPLAYERS[4]!.load(richest(4)).attrs.cover ?? {}) as object;
    const step = stepType === "sourceSet"
      ? { stepType, source }
      : { stepType, cover: { ...cover, place: "Drugo mjesto" }, ...(old && { removedSha256: sha256(canonicalizeJcs(old)) }) };
    const after = await replayer.apply(doc!, eventOf([step]));
    expect(after.content.eq(doc!.content)).toBe(true);
    // The next step of the text does check, as before.
    const typed = { stepType: "replace", from: 1, to: 1, slice: { content: [{ type: "text", text: "a" }] } };
    await expect(replayer.apply(after, eventOf([typed]))).rejects.toThrow();
  });
});

describe("a fault in what is kept", () => {
  const source = readFileSync(new URL("./block-cache.ts", import.meta.url), "utf8");
  /** The module with `from` replaced by `to`: the comparison above has to notice it. */
  function broken(...changes: readonly (readonly [from: string, to: string])[]): Cache {
    let text = source;
    for (const [from, to] of changes) {
      expect(text).toContain(from);
      text = text.replaceAll(from, to);
    }
    const { outputText } = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
    const exports = {} as Cache;
    compileFunction(outputText, ["exports", "require", "TextEncoder"])(exports, (name: string) => (name === "../jcs" ? jcs : pmModel), TextEncoder);
    return exports;
  }
  const noticed = (cache: Cache) => VERSIONS.flatMap((version) => differences(cache, version).map((name) => `v${version} ${name}`));

  it("finds none in the module as it is", () => {
    expect(noticed(broken())).toEqual([]);
  });

  it.each([
    ["repeated ids are not compared", [["if (seen.has(id)) return null;", ""]], "v1 the same block twice"],
    ["ids are compared with their case", [[".toLowerCase()", ""]], "v3 the same id in other letters"],
    ["ids inside a box are left out", [["ids.push(String(child.attrs.nodeId).toLowerCase());", ""]], "v4 the id of a block inside a box, at the top"],
    ["an empty document is not looked for", [["if (document.childCount === 0) return null;", ""]], "v1 no block at all"],
    ["the sources and the cover are kept", [["const { head, tail } = frameOf(document);", "const { head, tail } = (frame ??= frameOf(document));"], ["const COMMA =", "let frame: any; const COMMA ="]], "v2 one more source and no other change"],
    ["blocks are kept by id, not as objects", [["new WeakMap<PmNode, BlockText>()", "new Map<any, BlockText>()"], ["texts.get(block)", "texts.get(block.attrs.nodeId)"], ["texts.set(block,", "texts.set(block.attrs.nodeId,"]], "v1 other text under the same id"],
    ["a refusal does not go through the whole path", [["whole = null;", "whole = new Uint8Array();"]], "v5 a source that is not one"],
  ] as const)("is noticed when %s", (_, changes, where) => {
    expect(noticed(broken(...changes))).toContain(where);
  });

  it("is noticed when a block is written at another depth than it has in the document", () => {
    expect(depthDifferences(broken(["canonicalizeJcs([[alone.nodes[0]!]]).slice(2, -2)", "canonicalizeJcs([alone.nodes[0]!]).slice(1, -1)"]))).not.toEqual([]);
  });

  it.each([
    ["a block is settled without its check", [["    block.check();\n", ""]]],
    ["a block is settled before its check", [["    block.check();\n    settled.add(block);", "    settled.add(block);\n    block.check();"]]],
    ["the order and number of blocks are not checked", [["if (blocks[0] === undefined || !doc.type.validContent(doc.content))", "if (false)"], ["Fragment.from(blocks[0])", "doc.content"], [".check();\n  for", ";\n  for"]]],
  ] as const)("is noticed when %s", (_, changes) => {
    expect(settleDifferences(broken(...changes), 4)).toBeGreaterThan(0);
  });
});
