// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createTextAnchor } from "../../../../packages/editor-core/src/document/collaboration";
import { SuggestionCard } from "./SuggestionCard";
import { editorSuggestionsHr as t } from "./messages.hr";
import type { ActionOutcome, Decision } from "./suggestion-api";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

function mount(replacement: string, onDecide: (decision: Decision) => Promise<ActionOutcome>, readOnly = false) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const anchor = createTextAnchor({ nodeId: "22222222-2222-4222-8222-222222222222" as never,
    nodeText: "Naslov rada", start: 0, end: 6 });
  act(() => root.render(h(SuggestionCard, { viewer: "student", readOnly, onDecide, suggestion: {
    id: "s1", number: 1, rowSeq: 1, state: "pending", madeAt: "2026-11-20T10:00:00Z", isOwn: false, anchor, replacement,
  } })));
  return host;
}

it("labels deletion without inventing replacement text on a submitted work", () => {
  const host = mount("", async () => "ok", true);
  expect(host.querySelector("del")?.textContent).toBe("Naslov");
  expect(host.textContent).toContain(t.deletion);
  expect(host.querySelector("ins,button")).toBeNull();
});

it("distinguishes a space from a deletion and preserves line breaks", () => {
  const host = mount(" \n ", async () => "ok");
  expect(host.textContent).toContain(t.spaces);
  expect(host.querySelector("ins")?.textContent).toBe(" \n ");
  expect(host.textContent).not.toContain(t.deletion);
});

it("sends a single decision and prevents a second change while saving is unconfirmed", async () => {
  let finish!: (value: ActionOutcome) => void;
  const decide = vi.fn(() => new Promise<ActionOutcome>(resolve => { finish = resolve; }));
  const host = mount("Uvod", decide);
  const accept = host.querySelector<HTMLButtonElement>('[data-decision="accept"]')!;
  const reject = host.querySelector<HTMLButtonElement>('[data-decision="reject"]')!;
  act(() => { accept.click(); reject.click(); });
  expect(decide).toHaveBeenCalledTimes(1);
  expect(decide).toHaveBeenCalledWith("accept");
  expect(accept.textContent).toBe(t.sending);
  expect(reject.textContent).toBe(t.reject);
  await act(async () => finish("pending"));
  expect(host.querySelector('[role="status"]')?.textContent).toBe(t.toast.pending);
  expect(accept.disabled && reject.disabled).toBe(true);
});

it("keeps the preview and recovers the controls after a rejected promise", async () => {
  const host = mount("Uvod", async () => { throw new Error("offline"); });
  const reject = host.querySelector<HTMLButtonElement>('[data-decision="reject"]')!;
  await act(async () => reject.click());
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.errors.unavailable);
  expect(host.querySelector("ins")?.textContent).toBe("Uvod");
  expect(reject.disabled).toBe(false);
});
