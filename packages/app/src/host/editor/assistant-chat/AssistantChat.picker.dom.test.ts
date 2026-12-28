// @vitest-environment jsdom
// ED-D-SVRHE-PREKIDACI (prototype assist.js P, btn, aiPick, aiBack): the student picks the purpose on a grid of
// cards; the purposes the assignment does not allow are listed under "Nije uključeno za ovaj zadatak" with the
// teacher's reason. The notice and the port are fakes; every text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const notice = vi.hoisted(() => ({ view: {} as Record<string, unknown> }));
vi.mock("../assistant-rules/assistant-rules", () => ({
  useAssignmentNotice: () => ({ kind: "available", readAt: null, view: notice.view }),
}));

import { AssistantChatView } from "./AssistantChatEntry";
import type { AssistantPort } from "./assistant-chat";
import { assistantChatHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "0f0e0d0c-0b0a-4908-8706-050403020190";

describe("ED-D-SVRHE-PREKIDACI Asistent: the purpose grid", () => {
  let root: Root | undefined;
  let scopes = 0;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const asked: string[] = [];
  const port: AssistantPort = {
    ask: async (input) => { asked.push(input.purposeKey); return { kind: "answered", conversationId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c91" }; },
    read: async () => ({ kind: "unavailable" }),
    availability: async () => ({ kind: "unavailable" }),
    remaining: async () => ({ kind: "unavailable" }),
    conversations: async () => ({ kind: "unavailable" }),
  };

  const mount = async (view: Record<string, unknown>, scope?: string) => {
    notice.view = view;
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    if (scope === undefined) scopes += 1;
    const s = scope ?? String(scopes).repeat(64).slice(0, 64);
    await act(async () => { root?.render(h(AssistantChatView, { assignmentId: ASSIGNMENT, scope: s, readOnly: false, port })); });
    return { host, scope: s };
  };
  const cardOf = (host: HTMLElement, key: string) => host.querySelector<HTMLButtonElement>(`[data-purpose="${key}"]`);
  const onCards = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("[data-purpose-picker] > div button")];
  const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); };

  it("shows the grid and no form until a purpose is picked; nothing is picked for the student", async () => {
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: ["formatting", "proofreading"] });
    expect(host.textContent).toContain(t.picker.title);
    expect(host.querySelector("textarea")).toBeNull();
    const on = onCards(host);
    expect(on.map((b) => b.dataset.purpose)).toEqual(["proofreading", "formatting"]);
    expect(on.every((b) => !b.disabled)).toBe(true);
    expect(on[0]!.textContent).toBe(`${t.picker.cards.proofreading.title}${t.picker.cards.proofreading.desc}`);
  });

  it("a picked purpose opens the form with its title, focuses the question and asks under that purpose", async () => {
    asked.length = 0;
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: ["formatting", "proofreading"] });
    await click(cardOf(host, "formatting")!);
    expect(host.querySelector("[data-purpose-picker]")).toBeNull();
    expect(host.querySelector("[data-purpose-chosen]")?.textContent).toContain(t.picker.cards.formatting.title);
    const field = host.querySelector("textarea")!;
    expect(document.activeElement).toBe(field);
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Ogledni izvor za oblikovanje");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { host.querySelector("form")!.requestSubmit(); });
    expect(asked).toEqual(["formatting"]);
  });

  it("‹ Svrhe goes back to the grid and focuses the first card", async () => {
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: ["proofreading", "translation"] });
    await click(cardOf(host, "translation")!);
    const back = host.querySelector<HTMLButtonElement>("[data-purpose-chosen] button")!;
    expect(back.textContent).toBe(`‹ ${t.picker.back}`);
    await click(back);
    expect(host.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(cardOf(host, "proofreading"));
  });

  it("the picked purpose is kept when the panel is opened again", async () => {
    const first = await mount({ aiPolicy: "allowed", aiPurposes: ["proofreading", "translation"] });
    await click(cardOf(first.host, "translation")!);
    act(() => root?.unmount());
    const again = await mount({ aiPolicy: "allowed", aiPurposes: ["proofreading", "translation"] }, first.scope);
    expect(again.host.querySelector("[data-purpose-chosen]")?.getAttribute("data-purpose-chosen")).toBe("translation");
  });

  it("a kept purpose the assignment no longer allows goes back to the grid", async () => {
    const first = await mount({ aiPolicy: "allowed", aiPurposes: ["proofreading", "translation"] });
    await click(cardOf(first.host, "translation")!);
    act(() => root?.unmount());
    const again = await mount({ aiPolicy: "allowed", aiPurposes: ["proofreading"] }, first.scope);
    expect(again.host.querySelector("[data-purpose-picker]")).not.toBeNull();
    expect(again.host.querySelector("textarea")).toBeNull();
  });

  it("transcription is shown as coming soon, last, and cannot be picked", async () => {
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: ["transcription", "proofreading"] });
    const card = cardOf(host, "transcription")!;
    expect(card.disabled).toBe(true);
    expect(card.textContent).toContain(t.picker.soon);
    expect(onCards(host).map((b) => b.dataset.purpose)).toEqual(["proofreading", "transcription"]);
  });

  it("lists the purposes that are not allowed, disabled, with the teacher's reason", async () => {
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: ["proofreading"], aiPurposeReasons: { translation: "Prijevod radite sami." } });
    const off = host.querySelector<HTMLDetailsElement>("[data-purposes-off]")!;
    expect(off.open).toBe(false);
    expect(off.querySelector("summary")!.textContent).toBe(t.picker.off(4));
    const buttons = [...off.querySelectorAll<HTMLButtonElement>("button")];
    expect(buttons.map((b) => b.dataset.purpose)).toEqual(["translation", "literature_search", "formatting", "transcription"]);
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(buttons[0]!.textContent).toContain("Prijevod radite sami.");
    expect(off.textContent).toContain(t.picker.offNote);
  });

  it("with no allowed purpose, says so in place of the grid", async () => {
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: [] });
    expect(host.querySelector("[data-purpose-picker]")!.textContent).toContain(t.noPurpose);
    expect(host.querySelector("textarea")).toBeNull();
  });

  it("summary-only has no grid and goes straight to the form", async () => {
    const { host } = await mount({ aiPolicy: "allowed", aiPurposes: ["literature_search"], aiSummaryOnly: true });
    expect(host.querySelector("[data-purpose-picker]")).toBeNull();
    expect(host.querySelector("[data-purpose-chosen]")).toBeNull();
    expect(host.querySelector("textarea")).not.toBeNull();
  });
});
