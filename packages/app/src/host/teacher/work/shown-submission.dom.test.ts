// @vitest-environment jsdom
// ARH-C2: a teacher action goes to the submission on screen and never by itself to a newer one. Invented ids only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { readFrame } from "../n06/read";
import { readTargets } from "../submissions/skupno/targets";
import { boundOf, judge, readLiveSubmission, sendForSubmission, targetOf, useShownSubmission, type LiveRead, type LiveSubmission, type ShownSubmission } from "./shown-submission";

vi.mock("../n06/read", () => ({ readFrame: vi.fn() }));
vi.mock("../submissions/skupno/targets", () => ({ readTargets: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const live = (id: string, revision = 1): LiveSubmission => ({ kind: "submission", id, revision });

describe("readLiveSubmission", () => {
  const receipt = { submissionId: "s1", version: 2 };
  const read = async (state: string, answer: unknown, held: unknown = null) => {
    vi.mocked(readFrame).mockResolvedValueOnce({ kind: "ready", facts: { state, receipt: held, assignmentId: "a1" } } as never);
    vi.mocked(readTargets).mockReset().mockResolvedValue(answer as never);
    return readLiveSubmission("d1");
  };
  const row = (submissionId: string | null, revision: number | null) => new Map([["d1", { documentId: "d1", submissionId, revision }]]);

  it.each(["predano", "nakon_roka"])("%s: the submission of the receipt", async (state) => {
    expect(await read(state, null, receipt)).toEqual(live("s1", 2));
    expect(readTargets).not.toHaveBeenCalled();
  });
  it("nije_predano: no submission", async () => { expect(await read("nije_predano", null)).toEqual({ kind: "none" }); });
  it("ceka: the recorded submission, although its receipt is not there yet", async () => {
    expect(await read("ceka", row("s2", 3))).toEqual(live("s2", 3));
    expect(vi.mocked(readTargets).mock.calls[0]!.slice(1, 3)).toEqual(["a1", ["d1"]]);
  });
  it.each([null, new Map(), row(null, null), row("s2", null)])("ceka without a usable answer (%o) is unknown, never unsubmitted", async (answer) => {
    expect(await read("ceka", answer)).toEqual({ kind: "unknown" });
  });
  it.each(["predano", "nakon_roka"])("%s without a readable receipt is never unsubmitted", async (state) => {
    expect(await read(state, null)).toEqual({ kind: "unknown" });
  });
});

describe("the target", () => {
  it("is ready only when the live submission is the revision on screen", () => {
    expect(targetOf(live("s1", 2), 2)).toEqual({ kind: "ready", id: "s1" });
    expect(targetOf(live("s1", 2), 1)).toEqual({ kind: "other", id: "s1" });
    expect(targetOf(live("s1", 2), null)).toEqual({ kind: "unshown" });
    expect(targetOf(null, 2)).toEqual({ kind: "checking" });
  });
  it("never reads an unknown state as an unsubmitted work", () => {
    expect(boundOf(targetOf({ kind: "unknown" }, 1))).toBeUndefined();
    expect(boundOf(targetOf({ kind: "none" }, null))).toBeNull();
  });
});

describe("judge", () => {
  it.each([
    ["s1", { kind: "ready", id: "s1" }, "ok"], ["s1", { kind: "ready", id: "s2" }, "new"], ["s1", { kind: "other", id: "s2" }, "new"],
    ["s1", { kind: "other", id: "s1" }, "other"], [undefined, { kind: "other", id: "s2" }, "other"], ["s1", { kind: "unshown" }, "unshown"], ["s1", { kind: "none" }, "withdrawn"],
    [null, { kind: "none" }, "ok"], [null, { kind: "ready", id: "s1" }, "new"], ["s1", { kind: "unknown" }, "unknown"],
  ] as const)("input for %s on %o is %s", (bound, target, verdict) => { expect(judge(bound, target)).toBe(verdict); });
});

describe("sendForSubmission", () => {
  it("sends the bound id once, without another read", async () => {
    const recheck = vi.fn(async () => live("s1"));
    const send = vi.fn(async () => ({ kind: "saved" }));
    expect(await sendForSubmission("s1", recheck, send)).toEqual({ result: { kind: "saved" } });
    expect(send).toHaveBeenCalledExactlyOnceWith("s1");
    expect(recheck).not.toHaveBeenCalled();
  });
  it.each([
    [live("s2"), { refused: "new" }], [{ kind: "none" }, { refused: "withdrawn" }], [{ kind: "unknown" }, { refused: "unknown" }],
    [live("s1"), { result: { kind: "conflict" } }],
  ] as [LiveSubmission, object][])("after a 409 with %o answers and never sends again", async (now, expected) => {
    const send = vi.fn(async () => ({ kind: "conflict" }));
    expect(await sendForSubmission("s1", async () => now, send)).toEqual(expected);
    expect(send).toHaveBeenCalledTimes(1);
  });
  it.each([[live("s1"), "new"], [{ kind: "unknown" }, "unknown"]] as [LiveSubmission, string][])("a draft that is now %o gets nothing", async (now, refused) => {
    const send = vi.fn(async () => ({ kind: "saved" }));
    expect(await sendForSubmission(null, async () => now, send)).toEqual({ refused });
    expect(send).not.toHaveBeenCalled();
  });
  it("a draft that is still a draft is sent without an id", async () => {
    const send = vi.fn(async () => ({ kind: "saved" }));
    await sendForSubmission(null, async () => ({ kind: "none" }), send);
    expect(send).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});

describe("useShownSubmission", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; });
  let seen!: ShownSubmission;
  const Probe = ({ read, ...shown }: { read: LiveRead; revision: number | null; snapshot: string; enabled?: boolean }) => {
    seen = useShownSubmission("d1", { ...shown, href: "/d1" }, read);
    return null;
  };
  const render = async (props: Parameters<typeof Probe>[0]) => {
    root ??= createRoot(document.createElement("div"));
    await act(async () => { root!.render(h(Probe, props)); });
  };

  it("answers for a work with no text on screen: gradable when unsubmitted, unshown when submitted", async () => {
    await render({ read: async () => ({ kind: "none" }), revision: null, snapshot: "" });
    expect(seen.target).toEqual({ kind: "none" });
    act(() => root!.unmount()); root = undefined;
    await render({ read: async () => live("s1"), revision: null, snapshot: "" });
    expect(seen.target).toEqual({ kind: "unshown" });
  });

  it("reads again when the text on screen changes and drops the earlier answer meanwhile", async () => {
    let finish!: (value: LiveSubmission) => void;
    const read = vi.fn<LiveRead>().mockResolvedValueOnce(live("s1", 1)).mockReturnValueOnce(new Promise((r) => { finish = r; }));
    await render({ read, revision: 1, snapshot: "a" });
    expect(seen.target).toEqual({ kind: "ready", id: "s1" });
    await render({ read, revision: 2, snapshot: "b" });
    expect(seen.target).toEqual({ kind: "checking" });
    await act(async () => { finish(live("s2", 2)); });
    expect(seen.target).toEqual({ kind: "ready", id: "s2" });
  });
  it("a failed read is unknown; a repeated one recovers", async () => {
    const read = vi.fn<LiveRead>().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(live("s1", 1));
    await render({ read, revision: 1, snapshot: "a" });
    expect(seen.target).toEqual({ kind: "unknown" });
    await act(async () => { await seen.recheck(); });
    expect(seen.target).toEqual({ kind: "ready", id: "s1" });
  });
  it("keeps a late P1 answer off the P2 view when both submissions have the same digest", async () => {
    let finish!: (value: LiveSubmission) => void;
    const read = vi.fn<LiveRead>().mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    await render({ read, revision: 1, snapshot: "same-digest:1" });
    await render({ read, revision: 1, snapshot: "same-digest:2", enabled: false });
    await act(async () => { finish(live("p1")); });
    expect(seen.target).toEqual({ kind: "checking" });
    read.mockResolvedValueOnce(live("p2"));
    await render({ read, revision: 1, snapshot: "same-digest:2" });
    expect(seen.target).toEqual({ kind: "ready", id: "p2" });
  });
  it("does not read while it is off", async () => {
    const read = vi.fn<LiveRead>();
    await render({ read, revision: 1, snapshot: "a", enabled: false });
    expect(read).not.toHaveBeenCalled();
  });
});
