// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { SummaryOutcome } from "@/client/process-summary";
import { readTimeMachineVersions, type VersionsResult } from "@/client/time-machine";
import { compositionOfAnswer, readTeacherComposition } from "../../shared/provenance/composition-read";
import type { OriginRead } from "../../shared/provenance/origin";
import { FAKE_SUMMARY } from "../n10/fake-port";
import WorkOverview from "./WorkOverview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/time-machine", () => ({ readTimeMachineVersions: vi.fn() }));
vi.mock("../../shared/provenance/composition-read", async (original) => ({
  ...await original<typeof import("../../shared/provenance/composition-read")>(), readTeacherComposition: vi.fn(),
}));

const ok: SummaryOutcome = { kind: "ok", summary: FAKE_SUMMARY };
let root: ReturnType<typeof createRoot>, host: HTMLElement;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  vi.mocked(readTeacherComposition).mockResolvedValue({ kind: "unavailable" });
  vi.mocked(readTimeMachineVersions).mockResolvedValue({ kind: "unavailable" });
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

function pending<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

async function show(documentId: string, summary: SummaryOutcome = ok) {
  await act(async () => { root.render(h(WorkOverview, { documentId, summary, replayHref: null })); });
}

it("drops the previous work's shares before the next answer, even when that read fails", async () => {
  const next = pending<OriginRead>();
  vi.mocked(readTeacherComposition).mockResolvedValueOnce(compositionOfAnswer({
    basis: { characters: 30, changes: 1 }, parts: [{ kind: "typed", characters: 30, changes: 1, percent: 100 }],
  })).mockReturnValueOnce(next.promise);
  await show("ogledni-a");
  expect(host.querySelector("#udio-rada")).not.toBeNull();
  await show("ogledni-b");
  expect(host.querySelector("#udio-rada")).toBeNull();
  await act(async () => { next.resolve({ kind: "unavailable" }); });
  expect(host.querySelector("#udio-rada")).toBeNull();
});

it("does not reuse submission marks after losing the summary and failing to reread versions", async () => {
  const next = pending<VersionsResult>();
  vi.mocked(readTimeMachineVersions).mockResolvedValueOnce({
    kind: "ready", versions: [{ kind: "submission", revision: 1, savedMinute: FAKE_SUMMARY.sessions.items[1]!.to }],
  }).mockReturnValueOnce(next.promise);
  const mark = () => host.querySelector('[data-kind="submitted"]');
  await show("ogledni-a");
  expect(mark()).not.toBeNull();
  await show("ogledni-a", { kind: "unavailable" });
  expect(mark()).toBeNull();
  await show("ogledni-a");
  expect(readTimeMachineVersions).toHaveBeenCalledTimes(2);
  expect(mark()).toBeNull();
  await act(async () => { next.resolve({ kind: "unavailable" }); });
  expect(mark()).toBeNull();
});
