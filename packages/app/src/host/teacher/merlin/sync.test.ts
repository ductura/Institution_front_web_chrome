import { describe, expect, it } from "vitest";
import { hasFailure, parseSync, syncLine, type SyncItem } from "./sync";
import { merlinSyncMessages as m } from "./sync.messages.hr";

const item = (over: Partial<SyncItem>): SyncItem => ({ packageId: "p1", requestedAt: "2026-11-24T10:00:00Z", state: "failed", errorCode: null, ...over });

describe("Merlin sync overview", () => {
  it("names the cause of a failed export, and says only that it failed for an unknown one", () => {
    expect(syncLine(item({ errorCode: "file_missing" })).text).toContain(m.errors.file_missing);
    expect(syncLine(item({ errorCode: "storage_unavailable" })).tone).toBe("alert");
    expect(syncLine(item({ errorCode: null })).text).toContain(m.failed);
  });
  it("does not call a ready or expired export a failure", () => {
    expect(syncLine(item({ state: "ready" })).tone).toBe("status");
    expect(hasFailure([item({ state: "expired" })])).toBe(false);
    expect(hasFailure([item({})])).toBe(true);
  });
  it("rejects a body of the wrong shape instead of guessing", () => {
    expect(parseSync({})).toBeNull();
    expect(parseSync({ items: [{ packageId: "p", requestedAt: "x", state: "bogus" }] })).toBeNull();
    expect(parseSync({ items: [{ packageId: "p", requestedAt: "x", state: "failed", errorCode: "weird" }] })).toEqual([
      { packageId: "p", requestedAt: "x", state: "failed", errorCode: null },
    ]);
  });
});
