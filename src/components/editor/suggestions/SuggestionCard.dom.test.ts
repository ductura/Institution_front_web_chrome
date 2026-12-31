// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createTextAnchor } from "../../../../packages/editor-core/src/document/collaboration";
import { SuggestionCard } from "./SuggestionCard";
import { editorSuggestionsHr as t } from "./messages.hr";
import type { Suggestion } from "./suggestion";
import type { ActionOutcome, Decision } from "./suggestion-api";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

function mount(replacement: string, onDecide: (decision: Decision, reason?: string) => Promise<ActionOutcome>, readOnly = false,
  extra: Partial<Suggestion> = {}, offersReason = true) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const anchor = createTextAnchor({ nodeId: "22222222-2222-4222-8222-222222222222" as never,
    nodeText: "Naslov rada", start: 0, end: 6 });
  act(() => root.render(h(SuggestionCard, { viewer: "student", readOnly, offersReason, onDecide, suggestion: {
    id: "s1", number: 1, rowSeq: 1, state: "pending", madeAt: "2026-11-20T10:00:00Z", isOwn: false, anchor, replacement, ...extra,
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

const type = (input: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

it("keeps rejecting one click and sends the reason only with Odbij, saying who reads it", async () => {
  const decide = vi.fn(async (): Promise<ActionOutcome> => "invalid");
  const host = mount("Uvod", decide);
  expect(host.querySelector("input")).toBeNull();
  act(() => host.querySelector<HTMLButtonElement>("[data-reason-add]")!.click());
  const input = host.querySelector("input")!;
  expect(document.activeElement).toBe(input);
  expect(input.maxLength).toBe(300);
  expect(host.textContent).toContain(t.reason.hint);
  type(input, "  iz izvora  ");
  await act(async () => host.querySelector<HTMLButtonElement>('[data-decision="reject"]')!.click());
  expect(decide).toHaveBeenLastCalledWith("reject", "iz izvora");
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.reasonRefused);
  expect(input.value).toBe("  iz izvora  ");
  await act(async () => host.querySelector<HTMLButtonElement>('[data-decision="accept"]')!.click());
  expect(decide).toHaveBeenLastCalledWith("accept");
});

it("offers no reason where the server takes none", async () => {
  const decide = vi.fn(async (): Promise<ActionOutcome> => "ok");
  const host = mount("Uvod", decide, false, {}, false);
  expect(host.querySelector("[data-reason-add]")).toBeNull();
  await act(async () => host.querySelector<HTMLButtonElement>('[data-decision="reject"]')!.click());
  expect(decide).toHaveBeenLastCalledWith("reject");
});

it("shows the reason of a rejected suggestion as text", () => {
  const host = mount("Uvod", async () => "ok", false, { state: "rejected", rejectReason: "<b>$& iz izvora</b>" });
  expect(host.querySelector("[data-reject-reason]")?.textContent).toBe(t.reason.given.replace("{reason}", () => "<b>$& iz izvora</b>"));
  expect(host.querySelector("[data-reject-reason] b, input")).toBeNull();
});
