// The fields the list carries since KOM-OBAVEZNO-KRUG, KOM-POTVRDA and KOM-VISE-MJESTA. Invented data only.
import { describe, expect, it } from "vitest";

import { threadsFromList } from "./comments";

const T = "aaaaaaaa-0000-4000-8000-000000000001";
const anchor = (quote: string) => ({
  nodeId: "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6", quote, prefix: "", suffix: "", startHint: 1, endHint: 6,
});
const row = (extra: Record<string, unknown> = {}) => ({
  threadId: T, commentId: "bbbbbbbb-0000-4000-8000-000000000001", position: 1, authorRole: "teacher", isOwn: false,
  body: "Izvor.", anchor: anchor("prvo"), state: "resolved", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null,
  kind: "must", revision: 2, ...extra,
});

describe("threadsFromList: round, mandatory, confirmed, also", () => {
  it("reads the derived fields of the first row", () => {
    const [thread] = threadsFromList({ comments: [row({ round: 2, mandatory: true, confirmed: true, also: [anchor("drugo")] })] })!;
    expect(thread).toMatchObject({ round: 2, mandatory: true, confirmed: true });
    expect(thread!.also).toEqual([anchor("drugo")]);
  });

  it("takes an older answer without them as not known", () => {
    const [thread] = threadsFromList({ comments: [row()] })!;
    expect(thread).toMatchObject({ round: null, mandatory: false, confirmed: false, also: [] });
  });

  it("leaves out an also entry that is no anchor, and refuses fields out of shape", () => {
    expect(threadsFromList({ comments: [row({ also: [anchor("drugo"), { quote: "x" }] })] })![0]!.also).toHaveLength(1);
    expect(threadsFromList({ comments: [row({ round: 0 })] })).toBeNull();
    expect(threadsFromList({ comments: [row({ mandatory: "da" })] })).toBeNull();
    expect(threadsFromList({ comments: [row({ confirmed: 1 })] })).toBeNull();
    expect(threadsFromList({ comments: [row({ also: "x" })] })).toBeNull();
  });
});
