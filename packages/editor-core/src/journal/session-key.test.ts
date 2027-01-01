import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  beforeJournalLocks, forgetJournalKey, journalEpoch, journalKey, LAST_WRITE_LIMIT_MS, receiveJournalKey,
} from "./session-key";

const SCOPE = "1".repeat(64);
const OTHER = "2".repeat(64);
const TAG = "a".repeat(64);
/** Stands for the journal that does the last write. */
const JOURNAL = {};

const signIn = (scope = SCOPE, tag = TAG) => receiveJournalKey(new Response(
  JSON.stringify({ journalScope: scope, sessionTag: tag }), { headers: { "ductus-journal-key": "ab".repeat(32) } },
), journalEpoch());

/** A write that ends when the test says so. */
function write() {
  let end!: () => void;
  const done = new Promise<void>((resolve) => { end = resolve; });
  return { run: vi.fn(() => done), end: async () => { end(); await done; await Promise.resolve(); } };
}

describe("the journal key of an ended session (session-key.ts)", () => {
  let off = () => {};
  beforeEach(() => signIn());
  afterEach(() => {
    off();
    forgetJournalKey();
    vi.useRealTimers();
  });

  it("stays for the last write and goes when it ends", async () => {
    const last = write();
    off = beforeJournalLocks(SCOPE, JOURNAL, last.run);
    forgetJournalKey(TAG);
    expect(last.run).toHaveBeenCalledTimes(1);
    expect(journalKey(SCOPE, JOURNAL)).toBeDefined();
    await last.end();
    expect(() => journalKey(SCOPE, JOURNAL)).toThrow("journal locked");
  });

  it("only the journal of the last write can use it", async () => {
    const last = write();
    off = beforeJournalLocks(SCOPE, JOURNAL, last.run);
    forgetJournalKey(TAG);
    expect(() => journalKey(SCOPE, {})).toThrow("journal locked");
    expect(() => journalKey(SCOPE)).toThrow("journal locked");
    await last.end();
  });

  it("goes after the limit when the write does not end", () => {
    vi.useFakeTimers();
    off = beforeJournalLocks(SCOPE, JOURNAL, write().run);
    forgetJournalKey();
    vi.advanceTimersByTime(LAST_WRITE_LIMIT_MS - 1);
    expect(journalKey(SCOPE, JOURNAL)).toBeDefined();
    vi.advanceTimersByTime(1);
    expect(() => journalKey(SCOPE, JOURNAL)).toThrow("journal locked");
  });

  it("goes at once with nothing to write, with a write that throws, and for the next person", async () => {
    forgetJournalKey(TAG);
    expect(() => journalKey(SCOPE, JOURNAL)).toThrow("journal locked");
    await signIn();
    off = beforeJournalLocks(SCOPE, JOURNAL, () => { throw new Error("no sheet"); });
    forgetJournalKey(TAG);
    expect(() => journalKey(SCOPE, JOURNAL)).toThrow("journal locked");
    await signIn(OTHER, "b".repeat(64));
    expect(() => journalKey(SCOPE, JOURNAL)).toThrow("journal locked");
  });

  it("the worker is told to forget at once", () => {
    const worker = { postMessage: vi.fn() };
    off = beforeJournalLocks(SCOPE, JOURNAL, write().run);
    forgetJournalKey(TAG, worker as unknown as ServiceWorker);
    expect(worker.postMessage).toHaveBeenCalledWith({ type: "journal:forget", tag: TAG });
  });
});
