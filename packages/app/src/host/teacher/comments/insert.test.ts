// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { commentBankMessages as bankText } from "../comment-bank/messages.hr";
import { FAKE_BANK, fakeCommentBankPort } from "../comment-bank/fake-port";
import type { BankSave, CommentBankPort } from "../comment-bank/model";
import TeacherCommentsPanel, { type BankInsertion } from "./TeacherCommentsPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const ANCHOR = { nodeId: "n1", quote: "ogledni navod", prefix: "", suffix: "", startHint: 0, endHint: 16 };

const render = async (insert: BankInsertion | null, draft: typeof ANCHOR | null = ANCHOR, bank?: CommentBankPort) => {
  host ??= document.body.appendChild(document.createElement("div"));
  root ??= createRoot(host);
  await act(async () => {
    root!.render(createElement(TeacherCommentsPanel, {
      documentId: "d1", outcome: { kind: "ok", threads: [] }, placed: [], nodeOrder: [], draft: draft as never, revision: 1,
      current: () => true, insert, bank, onReload: () => undefined, onDraftDone: () => undefined, onShow: () => undefined,
    }));
  });
};
const field = () => host!.querySelector("form textarea") as HTMLTextAreaElement | null;
const type = async (value: string) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
  await act(async () => { setter.call(field(), value); field()!.dispatchEvent(new Event("input", { bubbles: true })); });
};

afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("bank insertion into the new comment (WEB-V17-BANK-INSERT)", () => {
  it("puts a bank text into the comment field, and the same text again on a new insertion", async () => {
    await render(null);
    await render({ n: 1, text: "Navedite izvor." });
    expect(field()!.value).toBe("Navedite izvor.");
    await type("Moj uvod.");
    await render({ n: 2, text: "Navedite izvor." });
    expect(field()!.value).toBe("Moj uvod.\n\nNavedite izvor.");
  });

  it("does not count a use itself: the bank card that sent the text already did (ARH-E7)", async () => {
    const counted: string[] = [];
    const bank: CommentBankPort = { ...fakeCommentBankPort(), used: async (id) => { counted.push(id); } };
    await render(null, ANCHOR, bank);
    await render({ n: 1, text: "Navedite izvor." }, ANCHOR, bank);
    expect(field()!.value).toBe("Navedite izvor.");
    expect(counted).toEqual([]);
  });

  it("does not apply an insertion that was already there when the form opened", async () => {
    await render({ n: 5, text: "Stari unos" }, null);
    await render({ n: 5, text: "Stari unos" });
    expect(field()!.value).toBe("");
  });

  it("does not re-apply the same insertion on a later render", async () => {
    await render(null);
    await render({ n: 1, text: "Jedan" });
    await type("");
    await render({ n: 1, text: "Jedan" });
    expect(field()!.value).toBe("");
  });
});

describe("Spremi u banku", () => {
  const sent: unknown[] = [];
  const portSaying = (answer: BankSave): CommentBankPort => ({
    read: async () => ({ kind: "ready", entries: [] }),
    remove: async () => ({ kind: "removed" }),
    update: async () => ({ kind: "gone" }),
    save: async (input) => { sent.push(input); return answer; },
  });
  const press = async () => {
    const button = [...host!.querySelectorAll("button")].find((b) => b.textContent === bankText.saveToBank)!;
    await act(async () => { button.click(); });
    await act(async () => {});
  };
  const chooseKind = async (value: string) => {
    const select = host!.querySelector("select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };

  it("sends the written text with the chosen kind and says it was saved", async () => {
    sent.length = 0;
    await render(null, ANCHOR, portSaying({ kind: "saved", entry: { id: "n1", kind: "praise", title: "Pohvala", label: null, category: null, body: "Dobar uvod." } }));
    await type("Dobar uvod.");
    await chooseKind("praise");
    await press();
    expect(sent).toEqual([{ text: "Dobar uvod.", kind: "praise", label: null, category: null }]);
    expect(host!.querySelector("[role=status]")?.textContent).toBe(bankText.entrySaved);
  });

  it("sends nothing while the comment is empty", async () => {
    sent.length = 0;
    await render(null, ANCHOR, portSaying({ kind: "unknown" }));
    const button = [...host!.querySelectorAll("button")].find((b) => b.textContent === bankText.saveToBank)!;
    expect(button.disabled).toBe(true);
    expect(sent).toEqual([]);
  });

  it("tells a full bank (422) in an alert and keeps the written comment", async () => {
    await render(null, ANCHOR, portSaying({ kind: "full" }));
    await type("Tekst koji ostaje.");
    await press();
    expect(host!.querySelector("form [role=alert]")?.textContent).toBe(bankText.bankFull);
    expect(field()!.value).toBe("Tekst koji ostaje.");
  });

  it("tells an expired sign-in and a refusal apart from success", async () => {
    await render(null, ANCHOR, portSaying({ kind: "signedOut" }));
    await type("Tekst.");
    await press();
    expect(host!.querySelector("form [role=alert]")?.textContent).toBe(bankText.signedOut);
    act(() => root?.unmount()); host?.remove(); root = null; host = null;
    await render(null, ANCHOR, portSaying({ kind: "unknown" }));
    await type("Tekst.");
    await press();
    expect(host!.querySelector("form [role=alert]")?.textContent).toBe(bankText.unknown);
    expect(host!.querySelector("form [role=status]")).toBeNull();
  });
});

it("inserts a saved comment into the whole-work draft with its bank category and never sends it automatically", async () => {
  HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
  const counted: string[] = [];
  const bank: CommentBankPort = { ...fakeCommentBankPort(), used: async (id) => { counted.push(id); throw new Error("not counted"); } };
  await render(null, null, bank);
  await act(async () => host!.querySelector<HTMLButtonElement>("[data-new-comment]")!.click());
  await type("Početak.");
  const click = (name: string) => act(async () => [...host!.querySelectorAll<HTMLButtonElement>("dialog button")].find((item) => item.textContent === name)!.click());
  await click("Moji komentari");
  const entry = FAKE_BANK[0]!;
  expect(counted).toEqual([]);
  await click(entry.body);
  expect(counted).toEqual([entry.id]);
  expect(field()!.value).toBe("Početak.\n\n" + entry.body);
  expect(host!.querySelector<HTMLSelectElement>("dialog select")?.value).toBe(entry.kind);
  await click("Moji komentari");
  await click(bankText.saveToBank);
  const updated = await bank.read();
  expect(updated.kind === "ready" && updated.entries.at(-1)).toMatchObject({ kind: entry.kind, body: field()!.value });
});
