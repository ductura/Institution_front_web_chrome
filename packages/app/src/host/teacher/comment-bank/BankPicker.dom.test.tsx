// @vitest-environment jsdom
// The „Iz banke” picker (WEB-V17-BANK-INSERT follow-up): search, kind filter, insertion and the field limit.
// Entries are invented.
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import BankPicker from "./BankPicker";
import { fakeCommentBankPort, FAKE_BANK } from "./fake-port";
import { commentBankMessages as t } from "./messages.hr";
import type { CommentBankPort } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;

function Field({ port, limit, start = "" }: { port: CommentBankPort; limit: number; start?: string }) {
  const [value, setValue] = useState(start);
  return h("div", null, h("output", { "data-field": "" }, value), h(BankPicker, { value, limit, onChange: setValue, port }));
}
async function show(port: CommentBankPort, limit = 2000, start = "") {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => { root!.render(h(Field, { port, limit, start })); });
}
const field = () => host!.querySelector("[data-field]")!.textContent;
const button = (label: string) => [...document.body.querySelectorAll("button")].find((b) => b.textContent === label) ?? null;
const click = async (label: string, index = 0) => {
  const all = [...document.body.querySelectorAll("button")].filter((b) => b.textContent === label);
  await act(async () => { all[index]!.click(); });
  await act(async () => {});
};
const set = async (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
};

afterEach(() => { act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ""; root = null; host = null; });

describe("BankPicker", () => {
  it("opens the bank, lists the entries and inserts the chosen one after what is written", async () => {
    await show(fakeCommentBankPort(), 2000, "Moj uvod.");
    expect(document.body.textContent).not.toContain(FAKE_BANK[0]!.body);
    await click(t.pickerOpen);
    expect(document.body.textContent).toContain(FAKE_BANK[0]!.body);
    await click(t.pickerInsert, 1);
    expect(field()).toBe(`Moj uvod.\n\n${FAKE_BANK[1]!.body}`);
    expect(document.body.querySelector("dialog[open]")).toBeNull();
  });

  it("searches by word (accents and case do not matter) and filters by kind", async () => {
    await show(fakeCommentBankPort());
    await click(t.pickerOpen);
    const search = document.body.querySelector<HTMLInputElement>("input[type=search]")!;
    await set(search, "ZAKLJUCAK");
    expect(document.body.textContent).toContain(FAKE_BANK[2]!.body);
    expect(document.body.textContent).not.toContain(FAKE_BANK[0]!.body);
    await set(search, "nema takvog teksta");
    expect(document.body.textContent).toContain(t.noMatch);
    await set(search, "");
    await set(document.body.querySelector<HTMLSelectElement>("select")!, "must");
    expect(document.body.textContent).toContain(FAKE_BANK[0]!.body);
    expect(document.body.textContent).not.toContain(FAKE_BANK[1]!.body);
  });

  it("keeps the field's limit: the inserted text is cut at the limit, never past it", async () => {
    await show(fakeCommentBankPort(), 20, "Početak.");
    await click(t.pickerOpen);
    await click(t.pickerInsert, 0);
    expect([...field()!].length).toBe(20);
    expect(field()!.startsWith("Početak.\n\n")).toBe(true);
  });

  it("says an empty bank is empty, and a failed read is not an empty bank (retry reads again)", async () => {
    let reads = 0;
    const port: CommentBankPort = { ...fakeCommentBankPort([]), read: async () => (++reads === 1 ? { kind: "unavailable" } : { kind: "ready", entries: [] }) };
    await show(port);
    await click(t.pickerOpen);
    expect(document.body.querySelector("[role=alert]")?.textContent).toContain(t.bankUnavailable);
    expect(document.body.textContent).not.toContain(t.emptyBank);
    await act(async () => { [...document.body.querySelectorAll("button")].find((b) => b.textContent === t.retry)?.click(); });
    await act(async () => {});
    expect(document.body.textContent).toContain(t.emptyBank);
    expect(field()).toBe("");
  });

  it("changes nothing when closed without a choice", async () => {
    await show(fakeCommentBankPort(), 2000, "Tekst.");
    await click(t.pickerOpen);
    await click(t.pickerClose);
    expect(field()).toBe("Tekst.");
    expect(button(t.pickerOpen)).not.toBeNull();
  });
});
