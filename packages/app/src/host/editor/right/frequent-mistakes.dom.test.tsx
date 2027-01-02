// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEVICE_OWNER_KEY, forgetPersonOnDevice } from "@/client/device-forget";
import { notePagePerson } from "@/client/page-person";
import { reviewDocOf } from "@/components/editor/review/model";
import { writeIgnored } from "@/components/editor/review/ignored";
import FrequentMistakes from "./FrequentMistakes";
import { mistakesHr as t } from "./frequent-mistakes.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const scope = "a".repeat(64);
const other = "a".repeat(63) + "b";
const key = "ductura.editor.mistakes.v1:" + scope;
const host = document.createElement("div");
let root: Root;
const sample = "Ogledni primjer uvijek vrijedi. Nikada nema odstupanja.";

function show(documentId = "one", text = sample, ids: string[] = ["absolute"]) {
  const doc = reviewDocOf([{ kind: "paragraph", text }]);
  act(() => root.render(<FrequentMistakes key={documentId} doc={doc} documentId={documentId} enabledCheckIds={ids} />));
}

function click(label: string) {
  const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent === label)!;
  act(() => button.click());
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(DEVICE_OWNER_KEY, scope);
  notePagePerson(scope);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  notePagePerson(null);
  vi.restoreAllMocks();
  localStorage.clear();
});

it("keeps only counts on request, never adds a repeated view and replaces corrected work", () => {
  show();
  expect(localStorage.getItem(key)).toBeNull();
  click(t.start);
  expect(host.textContent).toContain(t.kinds.absolute[2]);
  expect(host.textContent).toContain(t.count(2));
  show();
  click(t.refresh);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ one: { absolute: 2 } });
  show("two", "Uvijek postoji izbor.");
  click(t.refresh);
  expect(host.textContent).toContain(t.count(3));
  show("one", "Postoji izbor.");
  click(t.refresh);
  expect(host.textContent).toContain(t.empty);
  show();
  click(t.refresh);
  click(t.clear);
  expect(localStorage.getItem(key)).toBe("{}");
  expect(host.textContent).toContain(t.empty);
  click(t.stop);
  expect(localStorage.getItem(key)).toBeNull();
  show();
  expect(host.textContent).toContain(t.start);
});

it("honours disabled checks and ignored categories", () => {
  show("one", sample, []);
  click(t.start);
  expect(host.textContent).toContain(t.empty);
  writeIgnored(localStorage, "one", ["kind:absolute"]);
  show();
  click(t.refresh);
  expect(host.textContent).toContain(t.empty);
});

it("hides the list on a device change in another tab and rejects stale actions", () => {
  show();
  click(t.start);
  localStorage.setItem(DEVICE_OWNER_KEY, other);
  click(t.clear);
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ one: { absolute: 2 } });
  act(() => { window.dispatchEvent(new StorageEvent("storage", { key: DEVICE_OWNER_KEY })); });
  expect(host.textContent).toBe("");
  act(() => notePagePerson(other));
  expect(host.textContent).toBe("");
  show("other");
  expect(host.textContent).toContain(t.start);
  expect(host.textContent).not.toContain(t.count(2));
});

it("forgets counts on sign-out and hides the panel when identity disappears", () => {
  show();
  click(t.start);
  act(() => notePagePerson(null));
  expect(host.textContent).toBe("");
  forgetPersonOnDevice();
  expect(localStorage.length).toBe(0);
});

it("offers removal for unreadable data and reports refused writes", () => {
  localStorage.setItem(key, "invalid");
  show();
  expect(host.textContent).toContain(t.unavailable);
  click(t.stop);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error(); });
  click(t.start);
  expect(host.textContent).toContain(t.failed);
  expect(localStorage.getItem(key)).toBeNull();
});

it("sends nothing to the server, from the first count to removal", () => {
  const fetched = vi.fn();
  const beacon = vi.fn();
  vi.stubGlobal("fetch", fetched);
  Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: beacon });
  const opened = vi.spyOn(XMLHttpRequest.prototype, "open");
  show();
  click(t.start);
  click(t.refresh);
  click(t.clear);
  click(t.stop);
  expect(fetched).not.toHaveBeenCalled();
  expect(beacon).not.toHaveBeenCalled();
  expect(opened).not.toHaveBeenCalled();
  delete (navigator as { sendBeacon?: unknown }).sendBeacon;
  vi.unstubAllGlobals();
});
