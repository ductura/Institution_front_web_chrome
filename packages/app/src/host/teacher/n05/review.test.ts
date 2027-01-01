import { expect, it, vi } from "vitest";
import { DEMO_FAST_PATH } from "../../../../../../src/lib/i18n/demo-fast-path.hr";
import { appendNote, confirmReview, inspect, readNotes } from "./review";
import type { createApi } from "../../../../../../src/client/api";

const work = DEMO_FAST_PATH.find(item => item.work === "submitted")!;
const stamp = { revision: 3, reviewedAt: null };
const date = "2026-03-01T10:00:00.000Z";
const live = () => true;
const load = async () => ({ kind: "ok" as const, students: [work] });
const check = async () => stamp;
const mark = async () => ({ kind: "marked" as const, reviewedRevision: 3, reviewedAt: date });
type Call = ReturnType<typeof createApi>;

it("marks only the text currently shown and rejects a different server revision", async () => {
  const write = vi.fn(mark);
  expect(await confirmReview("a", work, 3, live, load, check, write)).toEqual({ revision: 3, reviewedAt: date });
  expect(write).toHaveBeenCalledExactlyOnceWith(work.documentId, 3);
  expect(await confirmReview("a", work, 3, live, load, check,
    async () => ({ ...await mark(), reviewedRevision: 4 }))).toBe("stale");
});

it("does not submit a mark for a stale selection or newer text", async () => {
  const write = vi.fn(mark);
  await confirmReview("a", work, 3, () => false, load, check, write);
  await confirmReview("a", work, 2, live, load, check, write);
  await confirmReview("a", work, 3, live, async () => ({ kind: "ok", students: [{ ...work,
    record: { ...work.record!, blocks: [] } }] }), check, write);
  expect(write).not.toHaveBeenCalled();
});

it("marks a submitted text whose record is not readable, and only while the text is the same (R-203)", async () => {
  const write = vi.fn(mark);
  const only = { ...work, lastChangeAt: null, record: null, recordUnavailable: true as const, textOnly: work.record!.blocks };
  expect(await confirmReview("a", only, 3, live, async () => ({ kind: "ok", students: [only] }), check, write)).toEqual({ revision: 3, reviewedAt: date });
  write.mockClear();
  expect(await confirmReview("a", only, 3, live, async () => ({ kind: "ok", students: [{ ...only, textOnly: [] }] }), check, write)).toBe("stale");
  expect(write).not.toHaveBeenCalled();
});

it("restores a confirmed review from the server and distinguishes a later submission", async () => {
  const call = (revision: number) => (async () => ({ ok: true, body: {
    reviewedRevision: 3, reviewedAt: date, currentRevision: revision, fromRevision: 3, toRevision: revision,
  }})) as unknown as Call;
  expect(await inspect("d", call(3))).toEqual({ revision: 3, reviewedAt: date });
  expect(await inspect("d", call(4))).toEqual({ revision: 4, reviewedAt: null });
});

it("writes private work notes only to the caller's notes endpoint and requires confirmation", async () => {
  const call = vi.fn(async () => ({ ok: true, status: 201, body: { id: "n", createdAt: date } }));
  const note = await appendNote("d", "Provjeri uvod", call as unknown as Call);
  expect(call).toHaveBeenCalledWith("work.teacher-notes.post", {
    params: { documentId: "d" }, query: undefined, body: { anchor: null, text: "Provjeri uvod" },
  });
  expect(note?.text).toBe("Provjeri uvod");
  const unavailable = async () => { throw Error("offline"); };
  expect(await appendNote("d", "Provjeri uvod", unavailable)).toBeNull();
  expect(await readNotes("d", unavailable)).toBeNull();
});
