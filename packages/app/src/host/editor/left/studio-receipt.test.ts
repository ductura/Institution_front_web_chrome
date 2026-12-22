import { describe, expect, it, vi } from "vitest";
import { createApi } from "@/client/api";
import { readStudioReceipt } from "./studio-receipt";

const stamp = { blockId: "blk_" + "a".repeat(32), exportedAt: "2026-03-15T12:15:00.000Z" };
const made = { ...stamp, kind: "ink", importedAt: "2026-03-17T12:15:00.000Z", hash: "b".repeat(64),
  importId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", packageHash: "e".repeat(64), history: null };
const check = async (data: unknown, status = 200) => {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(data, { status }));
  const outcome = await readStudioReceipt("rad-1", stamp, createApi({ baseUrl: "https://example.invalid", fetchImpl }));
  expect(new URL(String(fetchImpl.mock.calls[0]![0])).pathname).toBe("/api/v1/works/rad-1/imports/studio/blocks/" + stamp.blockId);
  expect(fetchImpl.mock.calls[0]![1]?.method).toBe("GET");
  return outcome;
};
describe("owner-only Studio receipt", () => {
  it("uses the same block and export date, returning a count only if history was sent", async () => {
    const summary = { kind: "ink", importedAt: made.importedAt, hash: made.hash };
    expect(await check(made)).toEqual({ ...summary, steps: null });
    expect(await check({ ...made, history: [{ at: stamp.exportedAt, timing: "recorded", hash: "d".repeat(64) }] }))
      .toEqual({ ...summary, steps: 1 });
  });
  it("hides unavailable or mismatched records", async () => {
    expect(await check({ code: "not_found" }, 404)).toBeNull();
    expect(await check({ ...made, blockId: "blk_" + "c".repeat(32) })).toBeNull();
    expect(await check({ ...made, exportedAt: made.importedAt })).toBeNull();
    expect(await check({ ...made, importedAt: "2026-02-31T12:15:00.000Z" })).toBeNull();
  });
});
