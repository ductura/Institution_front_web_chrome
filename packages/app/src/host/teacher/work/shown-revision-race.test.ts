// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { REVISION_ZERO_JCS } from "../../../../../editor-core/src/document/document/revision-zero";
import type { TimeMachineVersion } from "../../../../../../src/client/time-machine";
import { useShownRevision, type VersionsRead } from "./shown-revision";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const initial = { documentId: "d1", hash: "a".repeat(64), submitted: false };
const version = (revision: number, kind: TimeMachineVersion["kind"] = "checkpoint"): TimeMachineVersion =>
  ({ kind, revision, savedMinute: "2026-11-03T08:15:00.000Z" });

function Reader({ view, current, read, check }: { view: typeof initial; current: () => boolean; read: VersionsRead; check: NonNullable<Parameters<typeof useShownRevision>[6]> }) {
  const { revision, refresh, commentState } = useShownRevision(view.documentId, view.hash, view.submitted, current, true, read, check);
  return h("output", { onClick: refresh, "data-confirmed": commentState?.hash }, revision ?? "unknown");
}

let cleanup: (() => void) | undefined;
afterEach(() => { cleanup?.(); cleanup = undefined; });

async function mount(check: NonNullable<Parameters<typeof useShownRevision>[6]> = async () => ({ kind: "unchanged", submitted: false })) {
  const container = document.createElement("div");
  const root = createRoot(container);
  cleanup = () => act(() => root.unmount());
  const pending: Array<(result: Awaited<ReturnType<VersionsRead>>) => void> = [];
  const read: VersionsRead = () => new Promise<Awaited<ReturnType<VersionsRead>>>((resolve) => pending.push(resolve));
  let active = true;
  const current = () => active;
  const show = async (view: typeof initial) => {
    await act(async () => root.render(h(Reader, { view, current, read, check })));
    expect(container.textContent).toBe("unknown");
  };
  const answer = async (index: number, result: Awaited<ReturnType<VersionsRead>>) => {
    await act(async () => pending[index]!(result));
    return container.textContent;
  };
  await show(initial);
  return { show, answer, output: container.querySelector("output")!, reads: () => pending.length, signOut: () => { active = false; } };
}

it("retries once on mobile foreground after all four timed retries are exhausted", async () => {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  try {
    const { answer, reads } = await mount();
    for (let i = 0; i <= 4; i++) {
      expect(await answer(i, { kind: "unavailable" })).toBe("unknown");
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    }
    document.dispatchEvent(new Event("visibilitychange"));
    expect(reads()).toBe(5);
    visibility.mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(reads()).toBe(6);
    window.dispatchEvent(new Event("focus"));
    expect(reads()).toBe(6);
    const latest = { kind: "ready" as const, versions: [version(27)], confirmedRevision: 27 };
    expect(await answer(5, latest)).toBe("27");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(reads()).toBe(6);
  } finally {
    visibility.mockRestore();
    vi.useRealTimers();
  }
});

it.each([
  ["new text", { ...initial, hash: "b".repeat(64) }],
  ["another work with the same text", { ...initial, documentId: "d2" }],
  ["submission of unchanged text", { ...initial, submitted: true }],
] as const)("ignores a late live response after switching to %s", async (_, next) => {
  const { show, answer } = await mount();
  await show(next);
  const versions = next.submitted ? [version(27), version(26, "submission")] : [version(26)];
  expect(await answer(1, { kind: "ready", versions })).toBe("26");
  expect(await answer(0, { kind: "ready", versions: [version(25)] })).toBe("26");
});

it("does not revive a live revision when the visible page lacks the submission", async () => {
  const { show, answer } = await mount();
  await show({ ...initial, submitted: true });
  expect(await answer(0, { kind: "ready", versions: [version(25)] })).toBe("unknown");
  expect(await answer(1, { kind: "ready", versions: [version(26)], more: true })).toBe("unknown");
});

it("ignores an outstanding versions response after session end", async () => {
  const { signOut, answer } = await mount();
  signOut();
  expect(await answer(0, { kind: "ready", versions: [version(25)] })).toBe("unknown");
});

it("waits for the new text when publication 26 overtakes the list for text 25", async () => {
  const next = "b".repeat(64);
  const { show, answer } = await mount(async (_id, hash) =>
    hash === next ? { kind: "unchanged", submitted: false } : { kind: "state", submitted: false,
      hash: next, document: JSON.parse(REVISION_ZERO_JCS) });
  const result = { kind: "ready", versions: [version(26), version(25)] } as const;
  expect(await answer(0, { ...result, versions: [...result.versions] })).toBe("unknown");
  await show({ ...initial, hash: next });
  expect(await answer(1, { ...result, versions: [...result.versions] })).toBe("26");
});

it("does not label the live text if it became a submission with the same ETag", async () => {
  const { answer } = await mount(async () => ({ kind: "unchanged", submitted: true }));
  expect(await answer(0, { kind: "ready", versions: [version(26)] })).toBe("unknown");
});

it("never guesses from the first row when the server cannot bind the displayed text", async () => {
  const { answer } = await mount(async () => { throw new Error("unexpected legacy probe"); });
  const result = { kind: "ready" as const, versions: [version(27)], confirmedRevision: null };
  expect(await answer(0, result)).toBe("unknown");
});

it("uses the bound A after A to B to A without reviving the earlier replies", async () => {
  const { show, answer } = await mount(async () => { throw new Error("unexpected legacy probe"); });
  await show({ ...initial, hash: "b".repeat(64) });
  await show(initial);
  const result = (revision: number) => ({ kind: "ready" as const, versions: [version(revision)], confirmedRevision: revision });
  expect(await answer(2, result(27))).toBe("27");
  expect(await answer(1, result(26))).toBe("27");
  expect(await answer(0, result(25))).toBe("27");
});

it("forgets confirmed A while B is pending and the next A cannot be verified", async () => {
  const { show, answer } = await mount();
  const first = { kind: "ready" as const, versions: [version(25)], confirmedRevision: 25 };
  expect(await answer(0, first)).toBe("25");
  await show({ ...initial, hash: "b".repeat(64) });
  await show(initial);
  expect(await answer(2, { kind: "unavailable" })).toBe("unknown");
  expect(await answer(1, { kind: "ready", versions: [version(26)] })).toBe("unknown");
  await act(async () => { window.dispatchEvent(new Event("online")); });
  const latest = { kind: "ready" as const, versions: [version(27)], confirmedRevision: 27 };
  expect(await answer(3, latest)).toBe("27");
});

it("removes the previous confirmation before checking a write conflict on identical bytes", async () => {
  const { answer, output, reads } = await mount();
  const commentState = { ...initial, revision: 3 };
  expect(await answer(0, { kind: "ready", versions: [version(3)], confirmedRevision: 3, commentState })).toBe("3");
  expect(output.dataset.confirmed).toBe(initial.hash);
  await act(async () => { output.click(); });
  expect(output.textContent).toBe("unknown");
  expect(output.dataset.confirmed).toBeUndefined();
  expect(reads()).toBe(2);
  expect(await answer(1, { kind: "ready", versions: [version(5)], confirmedRevision: null })).toBe("unknown");
});
