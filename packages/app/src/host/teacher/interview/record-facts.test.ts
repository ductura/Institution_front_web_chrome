import { expect, it } from "vitest";
import { replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, type V4RecordedEdit, V4_DOCUMENT_ID, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { checkedInsertions } from "@/client/replay-record/checked-insertions";
const insert = (text: string, source: "paste" | "editor" | "drop" = "paste"): V4RecordedEdit =>
  ({ source, edit: s => s.tr.insertText(text, s.doc.content.size - 1) });

async function example(events: V4RecordedEdit[][] = [[insert("otok")]]) {
  const built = await buildRecordV4(events);
  const record = { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, replayStepsFor(record)!);
  if (!player.ok) throw new Error(player.reason);
  const receipt = {
    payloadDigestSha256: "a".repeat(64),
    payload: {
      documentId: V4_DOCUMENT_ID, submissionId: "predaja-1", assignmentId: "zadatak-1", revision: built.segments.length,
      artifactSha256: JSON.parse(built.segments.at(-1)!).finalDocumentHash as string,
      evidenceRecord: "continuous" as const, evidenceHeadSegmentHash: built.head!.segmentHash,
    },
  };
  return { receipt, player, record };
}

it("keeps the first four exact changes in record order", async () => {
  const checked = await example([
    [insert("zora", "drop"), insert("😀abc"), insert("otok", "editor")],
    [insert("kiša"), insert("dan"), insert("puno veći unos")],
  ]);
  expect(checkedInsertions(checked.receipt, checked)).toEqual([2, 3, 4, 5].map(step => ({
    step, characters: step === 5 ? 3 : 4, source: step === 3 ? "editor" : "paste",
  })));
});

it("drops a stale result even for a resubmission of the same version", async () => {
  const checked = await example();
  const { receipt } = checked;
  expect(checkedInsertions(null, checked)).toEqual([]);
  expect(checkedInsertions(receipt, null)).toEqual([]);
  expect(checkedInsertions({ ...receipt, payloadDigestSha256: "b".repeat(64) }, checked)).toEqual([]);
  for (const delta of [
    { submissionId: "predaja-2" }, { assignmentId: "zadatak-2" }, { documentId: "drugi" }, { revision: 2 },
    { evidenceHeadSegmentHash: "b".repeat(64) }, { artifactSha256: "b".repeat(64) },
  ]) {
    expect(checkedInsertions({ ...receipt, payload: { ...receipt.payload, ...delta } }, checked)).toEqual([]);
  }
});

it("withholds even earlier facts when a later segment, step or head is missing", async () => {
  const checked = await example([[insert("more")], [insert("otok")]]);
  const { receipt, record, player } = checked;
  const show = (proof: Parameters<typeof checkedInsertions>[1]) => checkedInsertions(receipt, proof);
  expect(show(checked)).toHaveLength(2);
  for (const delta of [{ head: null }, { segments: [] }, { segments: [record.segments[0]!, "{"] },
    { segments: [...record.segments].reverse() }, { head: { ...record.head!, segmentHash: "b".repeat(64) } }]) {
    expect(show({ ...checked, record: { ...record, ...delta } })).toEqual([]);
  }
  expect(show({ ...checked, player: { ...player, end: "stopped" } })).toEqual([]);
  expect(show({ ...checked, player: { ...player, entries: player.entries.slice(0, 1) } })).toEqual([]);
  expect(show({ ...checked, player: { ...player, documentAt: () => { throw new Error(); } } })).toEqual([]);
  expect(show({ ...checked, player: { ...player, paragraphHistory: () => [] } })).toEqual([]);
  const other = await example([[insert("more")], [insert("dan")]]);
  expect(show({ ...checked, player: other.player })).toEqual([]);
});

it("does not turn a replacement, multi-step edit or unreadable step into an insertion", async () => {
  const checked = await example([[insert("otok"), { source: "paste", edit: s => s.tr.insertText("otoci", 1, 5) },
    { source: "paste", edit: s => s.tr.insertText("a", 1).insertText("b", 2) }, insert("plaža")]]);
  const { player, receipt } = checked;
  const filtered = { ...player, documentAt: (i: number) => i === 1 ? null : player.documentAt(i) };
  expect(checkedInsertions(receipt, { ...checked, player: filtered }).map(f => f.step)).toEqual([5]);
});

it("never falls back to a general link or an inferred source", async () => {
  const checked = await example();
  const { receipt, player } = checked;
  const entry = player.entries[0]!;
  if (entry.entry !== "change") throw new Error();
  for (const delta of [{ sequence: 3 }, { segment: 1 }, { index: 0 }, { stepsNotReceived: true as const },
    { evidenceKind: "imported" as const }, { source: "editor" as const }]) {
    const entries = [{ ...entry, change: { ...entry.change, ...delta } }];
    expect(checkedInsertions(receipt, { ...checked, player: { ...player, entries } })).toEqual([]);
  }
  for (const assignmentId of ["", "..", "drugi/zadatak", "t?predano=3"]) {
    const invalid = { ...receipt, payload: { ...receipt.payload, assignmentId } };
    expect(checkedInsertions(invalid, { ...checked, receipt: invalid })).toEqual([]);
  }
});

it("withdraws all four facts if a later insertion contradicts the replay", async () => {
  const first = [insert("riba"), insert("otok"), insert("zora"), insert("jug")];
  const checked = await example([[...first, insert("dan")]]);
  const other = await example([[...first, insert("noć")]]);
  expect(checkedInsertions(checked.receipt, checked)).toHaveLength(4);
  expect(checkedInsertions(checked.receipt, { ...checked, player: other.player })).toEqual([]);
});

it("leaves whitespace and restored or suggested text out of the conversation", async () => {
  const checked = await example([[insert("  "), insert("tekst")]]);
  const { player, receipt } = checked;
  expect(checkedInsertions(receipt, checked).map(f => f.step)).toEqual([2]);
  for (const key of ["restore", "suggestion", "studio"]) {
    const entries = player.entries.map(e => e.entry === "change" ? { ...e, change: { ...e.change, [key]: {} } } : e);
    expect(checkedInsertions(receipt, { ...checked, player: { ...player, entries } })).toEqual([]);
  }
});
