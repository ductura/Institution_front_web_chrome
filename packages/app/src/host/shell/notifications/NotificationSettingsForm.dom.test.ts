// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import type { InboxAnswer, InboxTransport } from "./inbox";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("announces a teacher setting only after the server confirms the change", async () => {
  let finish!: (answer: InboxAnswer) => void;
  const pending = new Promise<InboxAnswer>(resolve => { finish = resolve; });
  const teacher: InboxTransport = {
    list: async () => ({ ok: false, status: 503 }),
    markRead: async () => ({ ok: false, status: 503 }),
    mutedKinds: async () => ({ ok: true, body: { kinds: [] } }),
    setMutedKinds: () => pending,
  };
  const host = document.createElement("div");
  const root = createRoot(host);
  try {
    await act(async () => root.render(createElement(NotificationSettingsForm, { teacher })));
    const input = host.querySelector("section input") as HTMLInputElement;
    const message = () => host.querySelector('section [role="status"]')?.textContent;
    await act(async () => input.click());
    expect(message()).toMatch(/Spremam/);
    expect(input.checked).toBe(true);
    await act(async () => finish({ ok: true, body: { kinds: ["submission_received"] } }));
    expect(message()).toMatch(/spremljen/i);
    expect(input.checked).toBe(false);
  } finally {
    act(() => root.unmount());
  }
});
