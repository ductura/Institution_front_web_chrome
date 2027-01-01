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

it("shows only the three fields advertised by the older host", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const { createFakeNotificationSettings } = await import("../../../i18n/notification-settings");
  try {
    await act(async () => root.render(createElement(NotificationSettingsForm, { notifications: createFakeNotificationSettings() })));
    expect(host.querySelectorAll("form input")).toHaveLength(3);
  } finally {
    act(() => root.unmount());
  }
});

it("offers the three additional student switches and shows the confirmed selection", async () => {
  const { StudentMutes, muteQueue } = await import("./student-settings");
  const host = document.createElement("div");
  const root = createRoot(host);
  let kinds: readonly string[] = ["deadline_reminder", "revision_sent"];
  const inbox: InboxTransport = {
    list: async () => ({ ok: false, status: 503 }),
    markRead: async () => ({ ok: false, status: 503 }),
    mutedKinds: async () => ({ ok: true, body: { kinds } }),
    setMutedKinds: async next => {
      kinds = next;
      return { ok: true, body: { kinds } };
    },
  };
  document.body.append(host);
  try {
    await act(async () => root.render(createElement(StudentMutes.Provider, { value: muteQueue() },
      createElement(NotificationSettingsForm, { studentInbox: inbox }))));
    const inputs = [...host.querySelectorAll<HTMLInputElement>("form input")];
    expect(inputs.map(input => input.checked)).toEqual([true, true, true, false, true, true]);
    await act(async () => inputs[3]!.click());
    await act(async () => inputs[4]!.click());
    await act(async () => inputs[5]!.click());
    await act(async () => host.querySelector<HTMLButtonElement>("form button")!.click());
    expect(kinds).toEqual(["revision_sent", "mentorship_opened", "returned_for_revision"]);
    expect(inputs.map(input => input.checked)).toEqual([true, true, true, true, false, false]);
    expect(host.querySelector('form [role="status"]')?.textContent).toMatch(/spremljene/);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("counts the offered kinds and undoes only edits since the latest confirmed save", async () => {
  const { createFakeNotificationSettings } = await import("../../../i18n/notification-settings");
  const port = createFakeNotificationSettings();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(createElement(NotificationSettingsForm, { notifications: port })));
    const input = host.querySelector<HTMLInputElement>("form input")!;
    expect(host.textContent).toContain("Uključeno 3 od 3");
    await act(async () => input.click());
    expect(host.textContent).toContain("Uključeno 2 od 3");
    await act(async () => host.querySelector<HTMLButtonElement>("form button")!.click());
    expect(port.saved().comment).toBe(false);
    await act(async () => input.click());
    const undo = [...host.querySelectorAll("button")].find(b => b.textContent === "Poništi izmjene")!;
    await act(async () => undo.click());
    expect(input.checked).toBe(false);
    expect(port.saved().comment).toBe(false);
    expect(host.textContent).not.toContain("Poništi izmjene");
  } finally { act(() => root.unmount()); host.remove(); }
});

it("respects the server's reminder choices, locks and rejected saves", async () => {
  const { ReminderSettings } = await import("./ReminderSettings");
  const { createPersonalStore } = await import("../../settings/personal/store");
  const host = document.createElement("div");
  const root = createRoot(host);
  const key = "notifications.reminder_offsets";
  const sent: string[] = [];
  let locked = false;
  const store = createPersonalStore({
    read: async () => ({ kind: "ready", values: [{ key, value: "1_3", bound: locked ? { locked: true } : null, source: "personal", updatedAt: null }] }),
    save: async changes => { sent.push(String(changes[0]?.value)); return { kind: "refused" }; },
  }, null, null);
  try {
    await act(async () => root.render(createElement(ReminderSettings, { store })));
    const select = host.querySelector("select")!;
    expect(select.value).toBe("1_3");
    expect([...select.options].map(o => o.value).sort()).toEqual(["1", "1_3", "1_3_7", "3", "7", "off"]);
    await act(async () => { select.value = "7"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(sent).toEqual(["7"]);
    expect(select.value).toBe("1_3");
    expect(host.textContent).toContain("Ova vrijednost nije prihvaćena.");
    locked = true;
    await act(async () => { await store.load(true); });
    expect(select.disabled).toBe(true);
  } finally { act(() => root.unmount()); }
});
