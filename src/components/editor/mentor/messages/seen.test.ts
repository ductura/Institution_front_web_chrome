import { describe, expect, it } from "vitest";

import { freshMessageIds, readMessagesSeen, writeMessagesSeen } from "./seen";

const m = (id: string, senderRole: "student" | "teacher", createdAt: string) => ({ id, senderRole, createdAt, text: "x" }) as never;

describe("ED-CIJELI D12 novo", () => {
  it("marks only the other side's messages after the last visit; none without a record", () => {
    const list = [m("1", "teacher", "2026-01-01T10:00:00Z"), m("2", "teacher", "2026-01-03T10:00:00Z"), m("3", "student", "2026-01-04T10:00:00Z")];
    const seen = Date.parse("2026-01-02T00:00:00Z");
    expect([...freshMessageIds(list, "student", seen)]).toEqual(["2"]);
    expect(freshMessageIds(list, "student", null).size).toBe(0);
  });
  it("keeps the visit per work and role and survives a broken store", () => {
    const map = new Map<string, string>();
    const s = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
    writeMessagesSeen("d", "student", 5.9, s);
    expect(readMessagesSeen("d", "student", s)).toBe(5);
    expect(readMessagesSeen("d", "teacher", s)).toBeNull();
    expect(readMessagesSeen("d", "student", { getItem: () => { throw new Error("off"); } })).toBeNull();
  });
});
