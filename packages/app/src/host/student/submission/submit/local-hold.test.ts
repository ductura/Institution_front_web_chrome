import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LOGOUT_HOLD_LIMIT_MS } from "../../../../../../../src/client/logout-hold";
import { deviceHasNewer, deviceHasPending, deviceText, sendLatestFromDevice } from "./local-hold";

const { scope, peek, text, work } = vi.hoisted(() => ({ scope: vi.fn(), peek: vi.fn(), text: vi.fn(), work: vi.fn() }));
vi.mock("../../../../../../../src/components/editor/EditorPage.scope", () => ({ readJournalScope: scope }));
vi.mock("../../../../../../../packages/editor-core/src/journal/atomic-dexie-journal", () => ({
  AtomicDexieJournal: { peekDocumentHold: peek, peekDocumentText: text },
}));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({ ...(await actual<object>()), readWork: work }));

const confirmed = { documentId: "test-document", revision: 7 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("indexedDB", {});
  scope.mockResolvedValue({ kind: "scope", scope: "test-scope" });
  work.mockResolvedValue({ kind: "ready", ...confirmed, revision: 8 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it.each(["storage", "scope", "error", "timeout"])("keeps the first check optional but never treats %s failure as a cleared queue for latest", async failure => {
  if (failure === "storage") vi.stubGlobal("indexedDB", undefined);
  if (failure === "scope") scope.mockResolvedValue({ kind: "noScope" });
  if (failure === "error") peek.mockRejectedValue(new Error("unavailable"));
  if (failure === "timeout") peek.mockImplementation(() => new Promise(() => {}));
  const first = deviceHasNewer(confirmed.documentId);
  await vi.advanceTimersByTimeAsync(LOGOUT_HOLD_LIMIT_MS);
  expect(await first).toBe(false);
  const latest = sendLatestFromDevice("assignment", confirmed);
  await vi.advanceTimersByTimeAsync(LOGOUT_HOLD_LIMIT_MS);
  expect(await latest).toBeNull();
  expect(work).not.toHaveBeenCalled();
});

it("returns a newer confirmed revision after local changes reach the server", async () => {
  peek.mockResolvedValue(false);
  expect(await sendLatestFromDevice("assignment", confirmed)).toEqual({ ...confirmed, revision: 8 });
  expect(work).toHaveBeenCalledExactlyOnceWith("assignment");
});

it.each([
  [{ held: false, undelivered: null }, { kind: "clear" }],
  [{ held: true, undelivered: null }, { kind: "pending" }],
  [{ held: true, undelivered: { nodes: [{ type: "paragraph", children: [{ text: "Tri izmišljene riječi", marks: [] }] }] } }, { kind: "undelivered", words: 3 }],
  [{ held: true, undelivered: { nodes: "nečitljivo" } }, { kind: "unknown" }],
])("says what the device holds beside the server's version: %j", async (read, expected) => {
  text.mockResolvedValue(read);
  expect(await deviceText(confirmed.documentId)).toEqual(expected);
  // Step 3 offers to send first only what can still be sent.
  expect(await deviceHasPending(confirmed.documentId)).toBe(expected.kind === "pending");
});

it.each(["storage", "scope", "error", "timeout"])("a journal that cannot be read (%s) is unknown, not clear", async failure => {
  if (failure === "storage") vi.stubGlobal("indexedDB", undefined);
  if (failure === "scope") scope.mockResolvedValue({ kind: "noScope" });
  if (failure === "error") text.mockRejectedValue(new Error("unavailable"));
  if (failure === "timeout") text.mockImplementation(() => new Promise(() => {}));
  const read = deviceText(confirmed.documentId);
  await vi.advanceTimersByTimeAsync(LOGOUT_HOLD_LIMIT_MS);
  expect(await read).toEqual({ kind: "unknown" });
});
