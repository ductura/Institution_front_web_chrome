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
  requestedAt: "2030-01-15T10:00:00.000000Z", signedAt: "2030-01-15T10:00:01.000000Z", keyLabel: "1234567890abcdef", dailyRoot: false,
};
let root: Root | undefined;
let host: HTMLElement;
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

async function open(verify: Verify, check: (bytes: Uint8Array) => Promise<RecordCheck>) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(RecordFileCheck, { verify, check })); });
}
const pick = (file: { size: number; arrayBuffer: () => Promise<ArrayBuffer> }) => act(async () => {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  input.dispatchEvent(new Event("change", { bubbles: true }));
});
const FILE = { size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
const compare = () => act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === t.compare)!.click(); });

it("shows the facts of a held record, and asks the institution only when told to", async () => {
  const verify = vi.fn<Verify>(async () => ({ kind: "matched", submittedAt: "", signedAt: "", keyId: "1234567890abcdef" }));
  await open(verify, async () => HELD);
  await pick(FILE);
  for (const text of [t.verified, t.scope, t.compareLead, HELD.submissionId]) expect(host.textContent).toContain(text);
  expect(host.textContent).not.toContain(t.dailyRoot);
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
