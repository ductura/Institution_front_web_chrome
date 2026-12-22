import type { Node as PmNode } from "@tiptap/pm/model";
import { describe, expect, it, vi } from "vitest";

import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";

import { buildRecordV4, V4_START_JCS, v4Schema, type V4Edit } from "./replay-record-v4.fixture";
import { canonicalTextOf, createBrowserReplayStepsV1, createBrowserReplayStepsV4 } from "./replay-steps";
import { buildReplayTimeline } from "./replay-timeline";

/** How many blocks were written as text, and how many texts were hashed. Work, never time. */
const work = vi.hoisted(() => ({ blocks: 0, hashed: 0 }));

vi.mock("@/domain/forensics/jcs", async (original) => {
  const real = await original<typeof import("@/domain/forensics/jcs")>();
  return {
    ...real,
    canonicalizeJcs: (value: JcsJsonValue) => {
      const nodes = (value as { nodes?: unknown } | null)?.nodes;
      if (Array.isArray(nodes)) work.blocks += nodes.length;
      // One block is written as `[[block]]`; a list field of the document, such as its sources, is not one.
      else if (Array.isArray(value) && Array.isArray(value[0]) && (value[0][0] as { type?: unknown } | undefined)?.type !== undefined) work.blocks += 1;
      return real.canonicalizeJcs(value);
    },
  };
});
vi.mock("@/domain/forensics/crypto", async (original) => {
  const real = await original<typeof import("@/domain/forensics/crypto")>();
  return { ...real, sha256WebCrypto: (value: string) => (work.hashed++, real.sha256WebCrypto(value)) };
});

// Invented filler only, no real work or person.
const WORDS = "jednolična rečenica o tome kako se sporo piše dugačak rad bez ikakva stvarnog sadržaja".split(" ");
const blockId = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const typeAtEnd = (value: string): V4Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const newParagraph = (n: number): V4Edit => (state) =>
  state.tr.split(state.doc.content.size - 1, 1, [{ type: v4Schema.nodes.paragraph!, attrs: { nodeId: blockId(n) } }]);

const SEGMENTS = 2_400;
const WORDS_PER_SEGMENT = 3;
const SEGMENTS_PER_PARAGRAPH = 40;

describe("a long work as it is really typed (ARH-R1)", () => {
  it("hashes every event of 2400 segments but writes again only the blocks that changed", async () => {
    let word = 0;
    const plans = Array.from({ length: SEGMENTS }, (_, i) => [
      ...(i > 0 && i % SEGMENTS_PER_PARAGRAPH === 0 ? [newParagraph(i / SEGMENTS_PER_PARAGRAPH)] : []),
      ...Array.from({ length: WORDS_PER_SEGMENT }, () => typeAtEnd(`${WORDS[word++ % WORDS.length]} `)),
    ]);
    const events = plans.reduce((sum, plan) => sum + plan.length, 0);
    const r = await buildRecordV4(plans);

    const base = createBrowserReplayStepsV4();
    let checked = 0;
    const toCanonical = (document: PmNode) => (checked++, base.toCanonical(document));
    const replayer = { ...base, toCanonical, canonicalText: canonicalTextOf(toCanonical) };
    work.blocks = 0;
    work.hashed = 0;
    const timeline = await buildReplayTimeline({
      segments: r.segments, head: r.head, startDocument: V4_START_JCS, resumeDocuments: {}, sessionBreakAboveMinutes: Infinity,
    }, replayer);
    const { blocks, hashed } = work;
    if (!timeline.ok) throw new Error(timeline.reason);
    // The last change of each event; a new paragraph is one event of two steps.
    const lastOf = new Map(timeline.changes.map((change) => [change.sequence, change.index]));
    expect(lastOf.size).toBe(events);

    // Nothing is skipped: every event's whole document is checked and hashed.
    expect(checked).toBeGreaterThanOrEqual(events);
    expect(hashed).toBeGreaterThanOrEqual(events);

    // What writing every block at every event would cost, and what it costs now: every block once per segment,
    // the block typed in for each event between, and one more for each new paragraph and for the first text.
    let whole = 0;
    for (const index of lastOf.values()) whole += (timeline.documentAt(index) as { content: unknown[] }).content.length;
    const ends = r.ends.reduce((sum, end) => sum + end.childCount, 0);
    expect(whole).toBeGreaterThan(200_000);
    expect(blocks).toBeLessThanOrEqual(ends + (events - SEGMENTS) + SEGMENTS / SEGMENTS_PER_PARAGRAPH);
    expect(blocks).toBeLessThan(whole / 2.8);
  }, 120_000);
});

describe("canonicalTextOf", () => {
  const paragraph = (id: number, value: string) => ({
    type: "paragraph", id: blockId(id), children: value === "" ? [] : [{ type: "text", text: value, marks: [] }],
  });

  it("is byte for byte the whole document's text while blocks are added, moved, changed and removed", () => {
    const replayer = createBrowserReplayStepsV1();
    const document = (...nodes: JcsJsonValue[]) => replayer.load({ schemaVersion: 1, nodes });
    const first = document(paragraph(1, "Čšž \"navod\" \\ \u2028"), paragraph(2, ""), paragraph(3, "treći"));
    const other = document(paragraph(4, "četvrti"), paragraph(1, "drugi tekst istog odlomka"));
    const [a, b, c] = [first.child(0), first.child(1), first.child(2)];
    const [d, a2] = [other.child(0), other.child(1)];
    const make = (...blocks: PmNode[]) => first.type.create(first.attrs, blocks);
    const text = canonicalTextOf(replayer.toCanonical);
    for (const doc of [first, make(a, b, c), make(c, a, b), make(c, a2, b), make(b), make(d, b, a), first, other]) {
      expect(text(doc)).toBe(canonicalizeJcs(replayer.toCanonical(doc)));
    }
  });

  it("still refuses a whole document that is not valid though every block was seen before", () => {
    const replayer = createBrowserReplayStepsV1();
    const doc = replayer.load({ schemaVersion: 1, nodes: [paragraph(1, "jedan"), paragraph(2, "dva")] });
    const text = canonicalTextOf(replayer.toCanonical);
    text(doc);
    const twice = doc.type.create(doc.attrs, [doc.child(0), doc.child(1), doc.child(0)]);
    expect(() => replayer.toCanonical(twice)).toThrow();
    expect(() => text(twice)).toThrow();
  });

  it("writes the whole document when its blocks cannot be matched one to one", () => {
    const doc = v4Schema.nodeFromJSON({ type: "doc", content: [] });
    const canonical = { b: [1], a: "x", nodes: [{ type: "paragraph" }] } as JcsJsonValue;
    expect(canonicalTextOf(() => canonical)(doc)).toBe(canonicalizeJcs(canonical));
  });
});
