// @vitest-environment jsdom
import { act, createElement } from "react";
import axe from "axe-core";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { PersonalChange, PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { createPersonalStore } from "../../settings/personal/store";
import { DigestSettings } from "./DigestSettings";
import { inboxRoute, readDigestInbox, readUnreadIds, type InboxAnswer, type InboxTransport } from "./inbox";
import { entriesOf, INITIAL } from "./notifications-state";
import ShellNotifications from "./ShellNotifications";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented identifiers only; the page is the contract's own vector.
const vector = vectors.find((v) => v.route === "notifications.digest.list.get" && v.name === "inbox")!;
const page = vector.response.body as { notifications: Record<string, unknown>[]; nextBefore: null };
const ID = String(page.notifications[0]!.id);
const none = async (): Promise<InboxAnswer> => ({ ok: true, body: { notifications: [], nextBefore: null } });
const inbox = (body: unknown = page): InboxTransport => ({
  list: none, listDigest: async () => ({ ok: true, body }), markRead: async () => ({ ok: true, body: undefined }),
  mutedKinds: async () => ({ ok: true, body: { kinds: [] } }),
});

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });
const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const mount = async (element: ReturnType<typeof createElement>) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(element));
  await flush();
};

describe("the summary in the bell", () => {
  it("reads the contract's page and counts its line as unread for mark all", async () => {
    const read = await readDigestInbox(inbox());
    expect(read).toMatchObject({ kind: "available", items: [{ id: ID, targetId: ID, kind: "notification_digest", archivable: true }] });
    expect(await readUnreadIds(inbox())).toEqual([ID]);
    expect(inboxRoute({ kind: "notification_digest", targetId: ID })).toBe("/profil#postavke-obavijesti");
  });

  it("skips a summary whose counts or frequency cannot be read", async () => {
    const row = page.notifications[0]!;
    const unread = row.unread as Record<string, number>;
    for (const broken of [{ ...row, frequency: "hourly" }, { ...row, unread: null }, { ...row, unread: { ...unread, poruke: -1 } }, { ...row, periodStart: "jučer" }]) {
      expect(await readDigestInbox(inbox({ notifications: [broken], nextBefore: null }))).toMatchObject({ items: [] });
    }
  });

  it("says the whole summary in one line and links only the lists the role has", async () => {
    const read = await readDigestInbox(inbox());
    if (read.kind !== "available") throw new Error("unread page");
    const state = { ...INITIAL, items: read.items };
    const [teacher] = entriesOf(state, () => "/x", undefined, undefined, undefined, "teacher");
    expect(teacher!.text).toBe("Dnevni sažetak od 12. 10. 2026. Nepročitano: Rokovi: 1, Komentari: 2, Poruke: 3.");
    expect(teacher!.kind).toBeUndefined();
    expect(teacher!.links).toEqual([{ text: "Rokovi: 1", href: "/nastavnik/kalendar" }, { text: "Komentari: 2", href: "/nastavnik/moji-kolegiji" }, { text: "Poruke: 3", href: "/poruke" }]);
    const [admin] = entriesOf(state, () => "/x", undefined, undefined, undefined, "admin");
    expect(admin!.href).toBe("/poruke");
    expect(admin!.links).toEqual([{ text: "Poruke: 3", href: "/poruke" }]);
    const [unknown] = entriesOf(state, () => "/x");
    expect(unknown!.href).toBe("/x");
    expect(unknown!.links).toBeUndefined();
  });

  it("leads an administrator's summary to the conversations", async () => {
    await mount(createElement(ShellNotifications, { base: "/aplikacija", role: "admin", owner: "p2", transport: inbox() }));
    act(() => (document.querySelector('button[aria-label="Obavijesti, nepročitanih: 1"]') as HTMLButtonElement).click());
    const links = [...document.querySelectorAll('ul[aria-label="Popisi iz sažetka"] a')];
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Poruke: 3", "/aplikacija/poruke"]]);
  });

  it("shows the summary as one link with a named list of group links, and marks it read from a group link", async () => {
    const marked: string[] = [];
    await mount(createElement(ShellNotifications, { base: "/aplikacija", role: "student", owner: "p1", transport: { ...inbox(), markRead: async (id) => { marked.push(id); return { ok: true, body: undefined }; } } }));
    act(() => (document.querySelector('button[aria-label="Obavijesti, nepročitanih: 1"]') as HTMLButtonElement).click());
    const line = [...document.querySelectorAll("a")].find((a) => a.textContent?.includes("Dnevni sažetak"))!;
    expect(line.textContent).toContain("Nepročitano: Rokovi: 1, Komentari: 2, Poruke: 3.");
    const links = [...document.querySelectorAll('ul[aria-label="Popisi iz sažetka"] a')] as HTMLAnchorElement[];
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual([["Rokovi: 1", "/aplikacija/student/moj-tjedan"], ["Komentari: 2", "/aplikacija/student/moji-radovi"], ["Poruke: 3", "/aplikacija/poruke"]]);
    const found = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(found.violations.map((v) => v.id)).toEqual([]);
    links[0]!.addEventListener("click", (event) => event.preventDefault());
    await act(async () => links[0]!.click());
    expect(marked).toEqual([ID]);
  });
});

const row = (key: string, value: string | number): PersonalSetting => ({ key, value, source: "default", bound: null, updatedAt: null });

function server(fail = false) {
  let values = [row("notifications.digest", "off"), row("notifications.digest_hour", 8)];
  const sent: PersonalChange[] = [];
  const port: PersonalSettingsPort = {
    read: async () => ({ kind: "ready", values }),
    save: async (changes) => {
      sent.push(...changes);
      if (fail) return { kind: "failed" };
      values = values.map((v) => ({ ...v, value: changes.find((c) => c.key === v.key)?.value ?? v.value }));
      return { kind: "saved", values, changed: changes.map((c) => c.key) };
    },
  };
  return { sent, store: createPersonalStore(port, null, null) };
}

const selects = () => [...document.querySelectorAll("select")] as HTMLSelectElement[];
const choose = async (select: HTMLSelectElement, value: string) => {
  await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
};

describe("the summary choice", () => {
  it("offers off, daily, weekly and the hour, and saves each on the person's account", async () => {
    const { sent, store } = server();
    await mount(createElement(DigestSettings, { store }));
    const [frequency, hour] = selects();
    expect([...frequency!.options].map((o) => o.textContent)).toEqual(["Isključeno", "Dnevno", "Tjedno"]);
    expect(hour!.options).toHaveLength(24);
    expect(hour!.disabled).toBe(true);
    const found = await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
    expect(found.violations.map((v) => v.id)).toEqual([]);
    for (const select of selects()) expect(select.labels?.[0]?.textContent).toMatch(/sažetka/);
    await choose(frequency!, "weekly");
    expect(hour!.disabled).toBe(false);
    await choose(hour!, "17");
    expect(sent).toEqual([{ key: "notifications.digest", value: "weekly" }, { key: "notifications.digest_hour", value: 17 }]);
    expect(document.querySelector('[role="status"]')?.textContent).toBe("Postavka sažetka je spremljena.");
  });

  it("keeps the old choice and says so when the server does not keep the new one", async () => {
    await mount(createElement(DigestSettings, { store: server(true).store }));
    await choose(selects()[0]!, "daily");
    expect(selects()[0]!.value).toBe("off");
    expect(document.body.textContent).toContain("Promjena nije spremljena.");
    expect(document.querySelector('[role="status"]')?.textContent).toBe("");
  });
});
