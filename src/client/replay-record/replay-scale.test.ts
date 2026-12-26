import type { Node as PmNode } from "@tiptap/pm/model";
import { describe, expect, it, vi } from "vitest";

import { blockwiseBytes } from "../../../packages/editor-core/src/document/forensics/replay/block-cache";
import { buildRecordV4, V4_START_JCS, v4Schema, type V4Edit } from "./replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "./replay-steps";
import { buildReplayTimeline, WHOLE_DOCUMENT_EVERY_SEGMENTS } from "./replay-timeline";

/** The bytes of every document that was hashed. Work, never time. */
const work = vi.hoisted(() => ({ documents: 0 }));

vi.mock("@/domain/forensics/crypto", async (original) => {
  const real = await original<typeof import("@/domain/forensics/crypto")>();
  const count = (start: string) => { if (start.startsWith('{"nodes":[')) work.documents++; };
  return {
    ...real,
    sha256WebCrypto: (value: string) => (count(value), real.sha256WebCrypto(value)),
    sha256BytesWebCrypto: (value: Uint8Array<ArrayBuffer>) => (count(new TextDecoder().decode(value.subarray(0, 10))), real.sha256BytesWebCrypto(value)),
  };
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
  it("hashes every event of 2400 segments but reads again only the blocks that changed", async () => {
    let word = 0;
    const plans = Array.from({ length: SEGMENTS }, (_, i) => [
      ...(i > 0 && i % SEGMENTS_PER_PARAGRAPH === 0 ? [newParagraph(i / SEGMENTS_PER_PARAGRAPH)] : []),
      ...Array.from({ length: WORDS_PER_SEGMENT }, () => typeAtEnd(`${WORDS[word++ % WORDS.length]} `)),
    ]);
    const events = plans.reduce((sum, plan) => sum + plan.length, 0);
    const r = await buildRecordV4(plans);

    const base = createBrowserReplayStepsV4();
    // Every block that `toCanonical` reads, whether it reads a whole document or one block of it.
    let read = 0;
    const toCanonical = (document: PmNode) => (read += document.childCount, base.toCanonical(document));
    work.documents = 0;
    const timeline = await buildReplayTimeline({
      segments: r.segments, head: r.head, startDocument: V4_START_JCS, resumeDocuments: {}, sessionBreakAboveMinutes: Infinity,
    }, { ...base, toCanonical, canonicalBytes: blockwiseBytes(toCanonical) });
    const { documents } = work;
    if (!timeline.ok) throw new Error(timeline.reason);
    // The last change of each event; a new paragraph is one event of two steps.
    const lastOf = new Map(timeline.changes.map((change) => [change.sequence, change.index]));
    expect(lastOf.size).toBe(events);

    // Nothing is skipped: every event's whole document is hashed, and the start besides.
    expect(documents).toBe(events + 1);

    // What reading every block at every event would cost, and what it costs now: for each event the block typed in and
    // the stand-in around it, one more for each new paragraph, and every block at the ends that are read whole.
    let whole = 0;
    for (const index of lastOf.values()) whole += (timeline.documentAt(index) as { content: unknown[] }).content.length;
    const ends = r.ends.filter((_, i) => (i + 1) % WHOLE_DOCUMENT_EVERY_SEGMENTS === 0).reduce((sum, end) => sum + end.childCount, 0);
    expect(whole).toBeGreaterThan(200_000);
    expect(read).toBeLessThanOrEqual(2 * events + SEGMENTS / SEGMENTS_PER_PARAGRAPH + ends + 1);
    expect(read).toBeLessThan(whole / 10);
  }, 120_000);
});
