// @vitest-environment jsdom
// R-25: the picked record is checked without asking the server; the institution is asked only on the reader's click.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { Verify } from "./model";
import type { RecordCheck } from "./record-check";
import { MAX_RECORD_ZIP_BYTES } from "./record-check";
import RecordFileCheck from "./RecordFileCheck";
import { recordCheckText as t } from "./record-messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HELD: RecordCheck = {
  kind: "verified", submissionId: "11111111-1111-4111-8111-111111111111", artifactSha256: "a".repeat(64),
  requestedAt: "2030-01-15T10:00:00.000000Z", signedAt: "2030-01-15T10:00:01.000000Z", keyLabel: "1234567890abcdef", dailyRoot: false, list: "receiptKey",
};
let root: Root | undefined;
let host: HTMLElement;
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

type Props = Parameters<typeof RecordFileCheck>[0];
async function open(verify: Verify, check: NonNullable<Props["check"]>, published?: Props["published"]) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(RecordFileCheck, { verify, check, ...(published && { published }) })); });
}
const pick = (file: { size: number; arrayBuffer: () => Promise<ArrayBuffer> }) => act(async () => {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
const FILE = { size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
const click = (label: string) => act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
const compare = () => click(t.compare);

it("shows the facts of a held record, and asks the institution only when told to", async () => {
  const verify = vi.fn<Verify>(async () => ({ kind: "matched", submittedAt: "", signedAt: "", keyId: "1234567890abcdef" }));
  await open(verify, async () => HELD);
  await pick(FILE);
  for (const text of [t.verified, t.scopeSigned, t.compareLead, HELD.submissionId]) expect(host.textContent).toContain(text);
  for (const text of [t.dailyRoot, t.listUnsigned, t.listPublished]) expect(host.textContent).not.toContain(text);
  expect(verify).not.toHaveBeenCalled();
  await compare();
  expect(host.textContent).toContain(t.confirmed);
  // Another file starts over: the earlier confirmation is gone.
  await pick(FILE);
  expect(host.textContent).not.toContain(t.confirmed);
});

it("says that the key is another one, and offers the comparison again after an unanswered one", async () => {
  const verify = vi.fn<Verify>().mockResolvedValueOnce({ kind: "unavailable" })
    .mockResolvedValueOnce({ kind: "matched", submittedAt: "", signedAt: "", keyId: "0".repeat(16) });
  await open(verify, async () => HELD);
  await pick(FILE);
  await compare();
  expect(host.textContent).toContain(t.unavailable);
  await compare();
  expect(host.textContent).toContain(t.otherKey);
  expect(host.textContent).not.toContain(t.confirmed);
});

it("raises a problem as an alert, with no facts and no comparison", async () => {
  await open(vi.fn(), async () => ({ kind: "problem", part: "text" }));
  await pick(FILE);
  expect(host.querySelector('[role="alert"]')!.textContent).toContain(t.text);
  expect(host.querySelector("dl")).toBeNull();
  expect(host.querySelector("button")).toBeNull();
});

it("does not read a file larger than any record, and says when a file cannot be read", async () => {
  const check = vi.fn(async () => HELD);
  await open(vi.fn(), check);
  await pick({ ...FILE, size: MAX_RECORD_ZIP_BYTES + 1 });
  expect(host.textContent).toContain(t.tooLarge);
  await pick({ size: 3, arrayBuffer: async () => { throw new Error("gone"); } });
  expect(host.textContent).toContain(t.unreadable);
  expect(check).not.toHaveBeenCalled();
});

it("drops the late answer for an earlier file", async () => {
  const answers: ((result: RecordCheck) => void)[] = [];
  await open(vi.fn(), () => new Promise((resolve) => { answers.push(resolve); }));
  await pick(FILE);
  await pick(FILE);
  await act(async () => { answers[1]!({ kind: "notRecord" }); });
  await act(async () => { answers[0]!(HELD); });
  expect(host.textContent).toContain(t.notRecord);
  expect(host.textContent).not.toContain(t.verified);
});

it("says that the list of an older record is not signed", async () => {
  await open(vi.fn(), async () => ({ ...HELD, list: "unsigned" }));
  await pick(FILE);
  for (const text of [t.verified, t.scope, t.listUnsigned]) expect(host.textContent).toContain(text);
  expect(host.textContent).not.toContain(t.scopeSigned);
});

const OTHER_KEY: RecordCheck = { kind: "problem", part: "listKey" };

it("asks for the published keys only when told to, and checks the same file again with them", async () => {
  const check = vi.fn(async (_: Uint8Array, keys?: readonly string[]): Promise<RecordCheck> => (keys?.includes("new-key") ? { ...HELD, list: "publishedKey" } : OTHER_KEY));
  const published = vi.fn(async () => ["new-key"]);
  await open(vi.fn(), check, published);
  await pick(FILE);
  expect(host.querySelector('[role="alert"]')!.textContent).toContain(t.listKey);
  expect(host.querySelector("dl")).toBeNull();
  expect(published).not.toHaveBeenCalled();
  await click(t.compareKeys);
  expect(check).toHaveBeenLastCalledWith(new Uint8Array([1, 2, 3]), ["new-key"]);
  for (const text of [t.verified, t.listPublished]) expect(host.textContent).toContain(text);
});

it("never confirms a list whose key is not published or cannot be compared", async () => {
  const published = vi.fn().mockResolvedValueOnce("signedOut").mockResolvedValueOnce("unavailable").mockResolvedValueOnce(["another"]);
  await open(vi.fn(), async () => OTHER_KEY, published);
  await pick(FILE);
  for (const text of [t.signedOut, t.unavailable, t.listKeyUnknown]) {
    await click(t.compareKeys);
    expect(host.textContent).toContain(text);
    expect(host.textContent).not.toContain(t.verified);
  }
  // One message about the key: the answer replaces the first one.
  expect(host.querySelector('[role="alert"]')!.textContent).toContain(t.listKeyUnknown);
  expect(host.textContent).not.toContain(t.listKey);
  expect(host.textContent).toContain(t.problemNext);
});
