// @vitest-environment jsdom
// OPORAVAK-SLANJA: the author's choice of text in the dialog, with invented text and a server answer per test.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { undeliveredShown, type UndeliveredOffer } from "./conflict-resolution";
import { CONFLICT_DIALOG_EVENT } from "./save-state/save-state-store";
import { UndeliveredDialog } from "./UndeliveredDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = messagesHr.editor.undeliveredDialog;
const shared = messagesHr.editor.conflictDialog;
const doc = (text: string) => ({ schemaVersion: 1, nodes: [{ id: "a", type: "paragraph", children: [{ text }] }] }) as never;

describe("undeliveredShown", () => {
  const parts = (server: string, local: string) => {
    const shown = undeliveredShown({ doc: doc(server), revision: 4 }, doc(local));
    return shown.kind === "ready" ? shown.parts : shown.kind;
  };
  const side = (server: string, local: string, not: string) => (parts(server, local) as { kind: string; text: string }[])
    .filter((part) => part.kind !== not).map((part) => part.text).join("");

  it("marks only what this device added, also right after a word both sides have", () => {
    expect(parts("Zajednički početak", "Zajednički početak. Zaključak")).toEqual([
      { kind: "same", text: "Zajednički početak" }, { kind: "added", text: ". Zaključak" },
    ]);
  });
  it("shows a changed word whole, not its letters", () => {
    expect(side("Ogledni grad", "Ogledni gradovi", "added")).toBe("Ogledni grad");
    expect(parts("Ogledni grad", "Ogledni gradovi")).toContainEqual({ kind: "added", text: expect.stringMatching(/^ ?gradovi$/) });
  });
  it.each([
    ["Prvi. Drugi", "Prvi, Drugi, Treći"], ["Novija verzija rada", "Starija verzija, rada."], ["", "Tekst"], ["Tekst", ""], ["Isto", "Isto"],
  ])("keeps the whole text of both sides: %j and %j", (server, local) => {
    const words = (text: string) => text.split(/\s+/).filter(Boolean);
    expect(words(side(server, local, "removed"))).toEqual(words(local));
    expect(words(side(server, local, "added"))).toEqual(words(server));
  });
  it("carries the version it was read against, and says when there is none", () => {
    expect(undeliveredShown({ doc: doc("a"), revision: 4 }, doc("b"))).toMatchObject({ kind: "ready", revision: 4 });
    expect(undeliveredShown("signed-out", doc("b"))).toEqual({ kind: "signed-out" });
    expect(undeliveredShown(null, doc("b"))).toEqual({ kind: "unavailable" });
    expect(undeliveredShown({ doc: doc("a"), revision: 4 }, null)).toEqual({ kind: "unavailable" });
  });
});

describe("UndeliveredDialog", () => {
  let root: Root;
  let host: HTMLElement;
  // jsdom has no modal dialogs.
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
  });
  beforeEach(() => { host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  const button = (name: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.startsWith(name))!;
  const alerts = () => [...document.querySelectorAll('[role="alert"]')].map((one) => one.textContent).join(" ");
  const offer = (over: Partial<UndeliveredOffer> = {}) => ({
    serverVersion: vi.fn(async () => ({ doc: doc("Tekst"), revision: 4 })), local: () => doc("Tekst. Nastavak"),
    resolve: vi.fn(async () => "done" as const), ...over,
  }) as UndeliveredOffer & { serverVersion: ReturnType<typeof vi.fn>; resolve: ReturnType<typeof vi.fn> };
  const open = async (value: UndeliveredOffer) => {
    await act(async () => root.render(h(UndeliveredDialog, { offer: value })));
    await act(async () => button(shared.open).click());
  };

  it.each([[t.keepMine, "mine"], [t.takeServer, "server"]])("%s: one choice, over the version shown, also at a double click", async (name, choice) => {
    let finish!: (outcome: "done") => void;
    const value = offer({ resolve: vi.fn(() => new Promise<"done">((done) => { finish = done; })) });
    await open(value);
    await act(async () => { button(name).click(); button(name).click(); });
    expect(value.resolve.mock.calls).toEqual([[choice, 4]]);
    expect(button(t.keepMine).disabled && button(t.takeServer).disabled).toBe(true);
    await act(async () => finish("done"));
    expect(document.body.textContent).not.toContain(t.title);
  });

  it("opening and closing decides nothing", async () => {
    const value = offer();
    await open(value);
    await act(async () => { document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { cancelable: true })); });
    expect(document.body.textContent).not.toContain(t.title);
    expect(value.resolve).not.toHaveBeenCalled();
  });

  it.each(["refused", "unavailable", "signed-out", "not-holder"] as const)("%s: says so, reads the version again and allows a new choice over it", async (outcome) => {
    const value = offer({ resolve: vi.fn(async () => outcome) });
    await open(value);
    value.serverVersion.mockResolvedValue({ doc: doc("Novija"), revision: 5 });
    await act(async () => button(t.keepMine).click());
    expect(alerts()).not.toBe("");
    expect(value.serverVersion).toHaveBeenCalledTimes(2);
    await act(async () => button(t.keepMine).click());
    expect(value.resolve.mock.calls).toEqual([["mine", 4], ["mine", 5]]);
  });

  it.each([t.keepMine, t.takeServer])("%s, not applied: the focus goes back to that button once it opens again", async (name) => {
    // A browser drops the focus of a button that closes; jsdom does not.
    const drop = () => { (document.activeElement as HTMLElement).blur(); };
    await open(offer({ resolve: vi.fn(async () => { drop(); return "refused" as const; }) }));
    await act(async () => { button(name).focus(); button(name).click(); });
    expect(alerts()).toContain(shared.refused);
    expect(document.activeElement).toBe(button(name));
  });

  it("a choice that broke off is reported and can be repeated", async () => {
    const value = offer({ resolve: vi.fn(async () => { throw new Error("prekid"); }) });
    await open(value);
    await act(async () => button(t.keepMine).click());
    expect(alerts()).toContain(shared.failed);
    expect(button(t.keepMine).disabled).toBe(false);
  });

  it.each([[null, shared.unavailable], ["signed-out", shared.signedOutRead]] as const)("without the server's version (%s) nothing can be chosen, until it is read", async (answer, sentence) => {
    const value = offer();
    value.serverVersion.mockResolvedValueOnce(answer);
    await open(value);
    expect(alerts()).toContain(sentence);
    await act(async () => { button(t.keepMine).click(); button(t.takeServer).click(); });
    expect(value.resolve).not.toHaveBeenCalled();
    await act(async () => button(shared.retry).click());
    expect(button(t.keepMine).disabled).toBe(false);
  });

  it("opens from the save mark as well", async () => {
    const value = offer();
    await act(async () => root.render(h(UndeliveredDialog, { offer: value })));
    const event = new Event(CONFLICT_DIALOG_EVENT, { cancelable: true });
    await act(async () => { document.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(document.body.textContent).toContain(t.title);
  });
});
