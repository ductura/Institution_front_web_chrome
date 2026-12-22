// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { HostContext, type HostValue } from "../../context";
import { FAKE_BANK, fakeCommentBankPort } from "../comment-bank/fake-port";
import { commentBankMessages } from "../comment-bank/messages.hr";
import { entryStart, type BankEntry, type CommentBankPort } from "../comment-bank/model";
import BankPage from "./BankPage";
import { bankPageMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal <dialog>: the stub opens it the way the browser would.
HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;

describe("BankPage", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (port: CommentBankPort, leave?: (href: string) => void) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(BankPage, { port, leave }))); });
    return host;
  };
  const rows = (host: HTMLElement) => [...host.querySelectorAll('[data-testid="banka-tekst"]')].map((e) => e.textContent);
  const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const type = async (el: Element | null, value: string) => {
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
      el?.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const button = (host: ParentNode, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);

  /** Edit and remove live behind the row's "Više" button; they open in the row, under the button. */
  const choose = async (host: ParentNode, scope: ParentNode, name: string) => {
    await click(button(scope, t.more));
    await click(button(scope, name));
  };

  it("lists the bank with the exact count n od 200", async () => {
    const host = await mount(fakeCommentBankPort());
    expect(rows(host)).toHaveLength(3);
    expect(host.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("3 od 200");
  });
  it("keeps edit and remove behind Više in the row itself, remove last behind a line, and Esc returns the focus", async () => {
    const host = await mount(fakeCommentBankPort());
    const row = host.querySelector<HTMLElement>('[data-testid="banka-unos"]')!;
    const more = button(row, t.more)!;
    const panel = document.getElementById(more.getAttribute("aria-controls")!)!;
    expect(row.contains(panel)).toBe(true);
    expect(more.getAttribute("aria-label")).toBe(t.moreFor(entryStart(FAKE_BANK[0]!.body)));
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(panel.closest("[inert]")).not.toBeNull();
    await act(async () => { more.focus(); more.click(); });
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(panel.closest("[inert]")).toBeNull();
    expect([...panel.children].map((i) => i.textContent)).toEqual([t.edit, t.remove]);
    expect([...panel.children].map((i) => i.hasAttribute("data-danger"))).toEqual([false, true]);
    await act(async () => { button(panel, t.remove)!.focus(); });
    await act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(panel.closest("[inert]")).not.toBeNull();
    expect(document.activeElement).toBe(more);
    await choose(host, row, t.edit);
    expect(document.activeElement).toBe(host.querySelector("textarea"));
  });
  it("filters by search and kind, and says no match instead of empty", async () => {
    const host = await mount(fakeCommentBankPort());
    await type(host.querySelector('input[type="search"]'), "izvor");
    expect(rows(host)).toEqual(["Navedite izvor ove tvrdnje."]);
    await type(host.querySelector('input[type="search"]'), "nepostojece");
    expect(host.querySelector('[data-testid="banka-nema"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="banka-prazno"]')).toBeNull();
  });
  it("adds an entry and shows it with the new count; an empty text is not sent", async () => {
    const sent: unknown[] = [];
    const inner = fakeCommentBankPort();
    const host = await mount({ ...inner, save: async (i) => { sent.push(i); return inner.save(i); } });
    await click(button(host, t.add));
    await click(button(host, t.saveEntry));
    expect(sent).toHaveLength(0);
    expect(host.textContent).toContain("Unesite tekst unosa.");
    await type(host.querySelector("textarea"), "Ogledni novi komentar.");
    await click(button(host, t.saveEntry));
    expect(sent).toHaveLength(1);
    expect(rows(host)).toContain("Ogledni novi komentar.");
    expect(host.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("4 od 200");
  });
  it("filters by category, preserves it on editing and allows clearing it", async () => {
    const inner = fakeCommentBankPort();
    const host = await mount(inner);
    const select = async (name: string, value: string) => {
      const field = host.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!;
      await act(async () => { field.value = value; field.dispatchEvent(new Event("change", { bubbles: true })); });
    };
    await select("categoryFilter", "citation");
    expect(rows(host)).toEqual([FAKE_BANK[0]!.body]);
    await choose(host, host, t.edit);
    expect(host.querySelector<HTMLSelectElement>('select[name="category"]')!.value).toBe("citation");
    await type(host.querySelector("textarea"), "Dodajte izvor.");
    await click(button(host, t.saveEntry));
    expect(rows(host)).toEqual(["Dodajte izvor."]);
    await choose(host, host, t.edit);
    await select("category", "");
    await click(button(host, t.saveEntry));
    expect(rows(host)).toHaveLength(0);
    await select("categoryFilter", "none");
    expect(rows(host)).toContain("Dodajte izvor.");
  });
  it("edits an entry only after the server confirmed", async () => {
    const inner = fakeCommentBankPort();
    const host = await mount({ ...inner, update: async () => ({ kind: "rejected" }) });
    await choose(host, host.querySelectorAll('[data-testid="banka-unos"]')[0] as HTMLElement, t.edit);
    await type(host.querySelector("textarea"), "Promijenjeni tekst.");
    await click(button(host, t.saveEntry));
    expect(rows(host)).not.toContain("Promijenjeni tekst.");
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
  });
  it("keeps the entry's text as the row's title while it is edited", async () => {
    const host = await mount(fakeCommentBankPort());
    const row = host.querySelector<HTMLElement>('[data-testid="banka-unos"]')!;
    await choose(host, row, t.edit);
    expect(row.querySelector("textarea")).not.toBeNull();
    expect(row.querySelector('[data-testid="banka-tekst"]')?.textContent).toBe(FAKE_BANK[0]!.body);
    expect(button(row, t.more)).toBeUndefined();
  });
  it("drops the last message when a form or another action opens", async () => {
    const host = await mount(fakeCommentBankPort());
    const at = (n: number) => host.querySelectorAll<HTMLElement>('[data-testid="banka-unos"]')[n]!;
    const message = () => host.querySelector('[data-testid="banka-poruka"]');
    for (const open of [() => choose(host, at(1), t.edit), () => choose(host, at(1), t.remove), () => click(button(host, t.add))]) {
      await choose(host, at(0), t.edit);
      await click(button(at(0), t.saveEntry));
      expect(message()).not.toBeNull();
      await open();
      expect(message()).toBeNull();
      const cancel = button(host.querySelector("dialog[open]") ?? host, t.cancel);
      await click(cancel);
    }
  });
  it("shows the gold arrow on no quiet action that only opens a menu", async () => {
    // The server that knows sharing sends both fields; without them the action is not offered.
    const entries = FAKE_BANK.map((entry) => ({ ...entry, sharedCourseId: null, mine: true }));
    const host = await mount({ ...fakeCommentBankPort(entries), courses: async () => ({ kind: "ready", courses: [] }) });
    const arrow = '[class*="arrow"]';
    expect(button(host, commentBankMessages.share)!.querySelector(arrow)).not.toBeNull();
    expect(button(host, t.more)!.querySelector(arrow)).toBeNull();
  });
  it("brings the answer of a row into view after the focus, and nothing when there is no answer", async () => {
    const shown: string[] = [];
    const proto = HTMLElement.prototype as { scrollIntoView?: (options?: unknown) => void };
    const before = proto.scrollIntoView;
    proto.scrollIntoView = function scrollIntoView(this: HTMLElement, options?: unknown) {
      shown.push(`${this.dataset.testid} ${JSON.stringify(options)} ${document.activeElement === document.body ? "no focus" : "focused"}`);
    };
    try {
      const host = await mount({ ...fakeCommentBankPort(), update: async () => ({ kind: "unknown" }) });
      const row = host.querySelectorAll<HTMLElement>('[data-testid="banka-unos"]')[2]!;
      await choose(host, row, t.edit);
      expect(shown).toEqual([]);
      await click(button(row, t.saveEntry));
      expect(row.querySelector('[data-testid="banka-poruka"]')).not.toBeNull();
      expect(shown).toEqual(['banka-poruka {"block":"nearest"} focused']);
    } finally {
      if (before) proto.scrollIntoView = before; else delete proto.scrollIntoView;
    }
  });
  it("removes only after the confirmation, and the cancel removes nothing", async () => {
    const host = await mount(fakeCommentBankPort());
    await choose(host, host.querySelectorAll('[data-testid="banka-unos"]')[0] as HTMLElement, t.remove);
    await click(button(document.body, t.cancel));
    expect(rows(host)).toHaveLength(3);
    await choose(host, host.querySelectorAll('[data-testid="banka-unos"]')[0] as HTMLElement, t.remove);
    await click(button(document.body, t.confirmRemove));
    expect(rows(host)).toHaveLength(2);
    expect(host.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("2 od 200");
  });
  it("an entry that is gone (404 on edit) is dropped and said", async () => {
    const inner = fakeCommentBankPort();
    const host = await mount({ ...inner, update: async () => ({ kind: "gone" }) });
    await choose(host, host.querySelectorAll('[data-testid="banka-unos"]')[0] as HTMLElement, t.edit);
    await click(button(host, t.saveEntry));
    expect(rows(host)).toHaveLength(2);
    expect(host.querySelector('[data-testid="banka-poruka"]')?.textContent).toContain("više ne postoji");
  });
  it("a refused remove of an entry that is no longer there reads again and says so", async () => {
    const inner = fakeCommentBankPort();
    let reads = 0;
    const gone: BankEntry[] = FAKE_BANK.slice(1) as BankEntry[];
    const host = await mount({ ...inner, read: async () => (reads++ === 0 ? { kind: "ready", entries: FAKE_BANK } : { kind: "ready", entries: gone }), remove: async () => ({ kind: "rejected" }) });
    await choose(host, host.querySelectorAll('[data-testid="banka-unos"]')[0] as HTMLElement, t.remove);
    await click(button(document.body, t.confirmRemove));
    expect(rows(host)).toHaveLength(2);
    // Said, and read out, at the row that took its place.
    const next = host.querySelectorAll('[data-testid="banka-unos"]')[0]!;
    expect(next.querySelector('[data-testid="banka-poruka"]')?.textContent).toBe(t.goneFor(entryStart(FAKE_BANK[0]!.body)));
    expect(document.activeElement?.textContent).toBe(gone[0]!.body);
  });
  it("a remove the server did not confirm leaves the entry listed", async () => {
    const host = await mount({ ...fakeCommentBankPort(), remove: async () => ({ kind: "unknown" }) });
    await choose(host, host.querySelectorAll('[data-testid="banka-unos"]')[0] as HTMLElement, t.remove);
    await click(button(document.body, t.confirmRemove));
    expect(rows(host)).toHaveLength(3);
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
  });
  it("offers no new entry at 200 and says the bank is full", async () => {
    const full: BankEntry[] = Array.from({ length: 200 }, (_, i) => ({ id: `e${i}`, kind: "sugg", title: "Prijedlog", label: null, category: null, body: `Ogledni unos ${i}` }));
    const host = await mount(fakeCommentBankPort(full));
    expect(host.querySelector('[data-testid="banka-puna"]')).not.toBeNull();
    expect(button(host, t.add)).toBeUndefined();
    expect(host.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("200 od 200");
  });
  it("says unavailable with a button when the read fails, never an empty bank", async () => {
    const host = await mount({ ...fakeCommentBankPort(), read: async () => ({ kind: "unavailable" }) });
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.unavailable);
    expect(host.querySelector('[data-testid="banka-prazno"]')).toBeNull();
    expect(button(host, t.retry)).toBeDefined();
  });
  it("says an empty bank is empty", async () => {
    const host = await mount(fakeCommentBankPort([]));
    expect(host.querySelector('[data-testid="banka-prazno"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="banka-broj"]')?.textContent).toContain("0 od 200");
  });
  it("an expired sign-in on a write goes to sign-in, back to this page", async () => {
    const left: string[] = [];
    const host = await mount({ ...fakeCommentBankPort(), save: async () => ({ kind: "signedOut" }) }, (href) => { left.push(href); });
    await click(button(host, t.add));
    await type(host.querySelector("textarea"), "Ogledni tekst.");
    await click(button(host, t.saveEntry));
    expect(left).toHaveLength(1);
    expect(decodeURIComponent(left[0] ?? "")).toContain("/nastavnik/banka-komentara");
  });
});
