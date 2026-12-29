// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { AssistantChat } from "./AssistantChat";
import type { AssistantPort } from "./assistant-chat";
import { assistantChatHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const gate = vi.hoisted(() => {
  let release!: () => void;
  const wait = new Promise<void>((done) => { release = done; });
  return { wait, release, requested: vi.fn(), mounted: vi.fn() };
});
vi.mock("./AssistantChatEntry", async () => {
  gate.requested();
  await gate.wait;
  return { AssistantChatEntry: ({ assignmentId }: { assignmentId: string }) => {
    gate.mounted(assignmentId);
    return <textarea data-assistant-chat="" />;
  } };
});

it("loads only on opening and never revives a closed conversation when the chunk arrives", async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (id: string) => act(async () => { root.render(<AssistantChat assignmentId={id} scope="student" readOnly={false} />); });
  const click = async (target: HTMLElement) => { await act(async () => { target.focus(); target.click(); }); };
  try {
    await show("one");
    expect(gate.requested).not.toHaveBeenCalled();
    const entry = host.querySelector<HTMLButtonElement>('[data-entry="assistant-chat"]')!;
    await click(entry);
    await vi.waitFor(() => expect(gate.requested).toHaveBeenCalledOnce());
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.loadingConversation);
    const close = host.querySelector<HTMLButtonElement>("dialog button")!;
    expect(document.activeElement).toBe(close);
    await click(close);
    expect(document.activeElement).toBe(entry);
    await show("two");
    await act(async () => { gate.release(); await vi.dynamicImportSettled(); });
    expect(gate.mounted).not.toHaveBeenCalled();
    expect(host.querySelector("dialog")).toBeNull();
    await click(entry);
    await act(async () => { await vi.dynamicImportSettled(); });
    expect(gate.mounted).toHaveBeenCalledWith("two");
    expect(gate.mounted).not.toHaveBeenCalledWith("one");
    expect(host.querySelector("[data-assistant-chat]")).not.toBeNull();
    expect(document.activeElement).toBe(host.querySelector("dialog button"));
  } finally {
    gate.release();
    act(() => root.unmount());
    host.remove();
  }
});

const rules = vi.hoisted(() => ({ policy: "allowed" }));
vi.mock("../assistant-rules/assistant-rules", () => ({
  useAssignmentNotice: () => ({ kind: "available", view: { aiPolicy: rules.policy, aiPurposes: ["proofreading", "translation"] } }),
}));

it("offers an optional private review only for active proofreading and discards it on context changes", async () => {
  const { AssistantChatView } = await vi.importActual<typeof import("./AssistantChatEntry")>("./AssistantChatEntry");
  const { heldChat } = await import("./assistant-chat");
  const ask = vi.fn<AssistantPort["ask"]>().mockResolvedValue({ kind: "answered", conversationId: "reply" });
  const port: AssistantPort = {
    ask, read: async () => ({ kind: "unavailable" }), conversations: async () => ({ kind: "ok", conversations: [] }),
    availability: async () => ({ kind: "ok", enabled: true }), remaining: async () => ({ kind: "ok", limit: null, used: 0 }),
  };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (readOnly = false, assignmentId = "one", scope = "review") => act(async () => {
    root.render(<AssistantChatView assignmentId={assignmentId} scope={scope} readOnly={readOnly} port={port} />);
  });
  const click = (selector: string) => act(async () => { host.querySelector<HTMLElement>(selector)!.click(); });
  const review = () => host.querySelector<HTMLTextAreaElement>("[data-self-review] textarea");
  const note = "Nedostaje zarez prije veznika.";
  const write = async () => {
    await click("[data-self-review] summary");
    expect(review()!.value).toBe("");
    review()!.value = note;
    review()!.dispatchEvent(new Event("input", { bubbles: true }));
  };
  try {
    await show();
    expect(review()).toBeNull();
    await click('[data-purpose="translation"]');
    expect(review()).toBeNull();
    await click("[data-purpose-chosen] button");
    await click('[data-purpose="proofreading"]');
    await write();
    await show(true);
    expect(review()).toBeNull();
    await show();
    await write();
    rules.policy = "prohibited";
    await show();
    expect(review()).toBeNull();
    rules.policy = "allowed";
    await show();
    await write();
    await show(false, "two");
    await write();
    await show(false, "two", "other");
    await write();
    await show();
    await write();
    await click("[data-purpose-chosen] button");
    expect(review()).toBeNull();
    await click('[data-purpose="proofreading"]');
    await write();
    const field = host.querySelector<HTMLTextAreaElement>("textarea[id$='-prompt']")!;
    const paragraph = "Oblaci su se razišli ali još pada kiša.";
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, paragraph);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(review()!.value).toBe(note);
    const connection = vi.spyOn(navigator, "onLine", "get");
    try {
      connection.mockReturnValue(false);
      await act(async () => { window.dispatchEvent(new Event("offline")); });
      expect(review()!.value).toBe(note);
      expect(host.querySelector("button[type=submit]")!.matches(":disabled")).toBe(true);
      await act(async () => { host.querySelector("form")!.requestSubmit(); });
      expect(ask).not.toHaveBeenCalled();
      connection.mockReturnValue(true);
      await act(async () => { window.dispatchEvent(new Event("online")); });
      expect(review()!.value).toBe(note);
      expect(field.value).toBe(paragraph);
      expect(host.querySelector("button[type=submit]")!.matches(":disabled")).toBe(false);
    } finally {
      connection.mockRestore();
    }
    expect(JSON.stringify(heldChat("review", "one"))).not.toContain(note);
    expect([...new FormData(host.querySelector("form")!).values()]).not.toContain(note);
    expect(ask).not.toHaveBeenCalled();
    await click("button[type=submit]");
    expect(ask).toHaveBeenCalledWith({ assignmentId: "one", conversationId: null, purposeKey: "proofreading", paragraph }, expect.any(String));
    expect(review()!.value).toBe("");
    await write();
    await click("button[type=submit] + button");
    expect(review()!.value).toBe("");
  } finally {
    rules.policy = "allowed";
    act(() => root.unmount());
    host.remove();
  }
});
