// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { AssistantChat } from "./AssistantChat";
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
