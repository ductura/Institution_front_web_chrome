// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { LOCALE_KEY } from "../../../i18n/interface-locale";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { appMessagesEn, appMessagesHr } from "../../../i18n/catalogue";
import { ActionResult, ConfirmAction } from "./ActionResult";
import { useActionList, type ActionList, type ActionTexts, type ListRead } from "./action-list";
import { settleWrite, shownRefusal, type AnyAnswer } from "./write-outcome";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const t = appMessagesHr.actions;
type Waiting<T> = { resolve: (value: T) => void; reject: (reason: unknown) => void };
let reads: Waiting<ListRead<string[]>>[];
let writes: Waiting<AnyAnswer>[];
let actions: ActionList<string[]>;
let root: Root;
let host: HTMLElement;
let words: ActionTexts;
let cancelLabel: string | undefined;

const defer = <T,>(into: Waiting<T>[]) => () => new Promise<T>((resolve, reject) => { into.push({ resolve, reject }); });
const say = { done: "Uklonjeno.", refused: ({ status }: { status: number }) => (status === 409 ? "Netko je već uklonio stavku." : undefined) };

function Page() {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const list = useActionList(() => defer(reads)());
  actions = list;
  const write = () => list.act(() => settleWrite(defer(writes)), words);
  return createElement("main", null,
    createElement(ActionResult, { actions: list, hold: open }),
    list.list.kind === "ok" ? createElement("section", null,
      createElement("ul", null, list.list.value.map((item) => createElement("li", { key: item }, item))),
      createElement("input", { defaultValue: "", "aria-label": "Unos" }),
      createElement("input", { key: list.formKey, id: "draft", defaultValue: list.list.value[0] }),
      createElement("button", { id: "direct", onClick: () => void write() }, "Izravno"),
      createElement("button", { id: "opener", onClick: () => setOpen(true) }, "Ukloni")) : createElement("p", { id: "state" }, list.list.kind),
    createElement(ConfirmAction, {
      actions: list, open, title: "Ukloniti?", confirmLabel: "Potvrdi", cancelLabel, refused: say.refused, onConfirm: write, onClose: () => setOpen(false),
      children: createElement("input", { "aria-label": "Razlog", value: note, onChange: (e: { target: { value: string } }) => setNote(e.target.value) }),
    }));
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const read = async (value: ListRead<string[]> | "lost") => { const w = reads.shift(); if (value === "lost") w?.reject(new TypeError("network")); else w?.resolve(value); await flush(); };
const write = async (value: AnyAnswer | "lost") => { const w = writes.shift(); if (value === "lost") w?.reject(new TypeError("network")); else w?.resolve(value); await flush(); };
const ok = (...value: string[]): ListRead<string[]> => ({ kind: "ok", value });
const yes: AnyAnswer = { ok: true };
const no = (status: number): AnyAnswer => ({ ok: false, status, code: "x" });
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(label));
const press = async (target: HTMLElement | null | undefined) => { if (!target) throw new Error("no button"); await act(async () => { target.focus(); target.click(); }); };
const items = () => [...host.querySelectorAll("li")].map((li) => li.textContent);
const main = () => host.querySelector("main") as HTMLElement;
const focusText = () => document.activeElement?.textContent;

async function mount(locale: "hr" | "en" = "hr") {
  window.localStorage.setItem(LOCALE_KEY, locale);
  await act(async () => { root.render(createElement(LocaleProvider, { children: createElement(Page) })); });
}
beforeEach(() => { words = say; cancelLabel = undefined; reads = []; writes = []; host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("the list", () => {
  it("keeps the data and the input when the refresh after a success fails, and still says the success", async () => {
    await mount();
    await read(ok("a", "b"));
    const input = host.querySelector<HTMLInputElement>("section input") as HTMLInputElement;
    input.value = "upisano";
    await press(host.querySelector<HTMLElement>("#direct"));
    await write(yes);
    expect(focusText()).toBe("Uklonjeno.");
    await read({ kind: "unavailable" });
    expect(items()).toEqual(["a", "b"]);
    expect(host.querySelector("section input")).toBe(input);
    expect(input.value).toBe("upisano");
    expect(main().textContent).toContain("Uklonjeno.");
    expect(main().textContent).toContain(t.stale);
    await press(button(t.reload));
    await read(ok("b"));
    expect(items()).toEqual(["b"]);
    expect(main().textContent).not.toContain(t.stale);
    expect(focusText()).toBe(`Uklonjeno. ${t.reloaded}`);
  });

  it("keeps the success through every manual refresh, also a failed one", async () => {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    await write(yes);
    await read({ kind: "unavailable" });
    await press(button(t.reload));
    await read({ kind: "unavailable" });
    expect(focusText()).toContain(t.reload);
    expect(main().textContent).toContain("Uklonjeno.");
    for (const value of ["b", "c"]) {
      await act(async () => { void actions.check(); });
      await read(ok(value));
      expect(focusText()).toBe(`Uklonjeno. ${t.reloaded}`);
    }
  });

  it("says only the refresh when the last action was refused", async () => {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    await write(no(409));
    await read({ kind: "unavailable" });
    await press(button(t.reload));
    await read(ok("b"));
    expect(focusText()).toBe(t.reloaded);
  });

  it.each(["signedOut", "denied"] as const)("does not keep the data on %s, but keeps the outcome", async (kind) => {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    await write(yes);
    await read({ kind });
    expect(items()).toEqual([]);
    expect(host.querySelector("#state")?.textContent).toBe(kind);
    expect(main().textContent).toContain("Uklonjeno.");
  });

  it("a read that throws is unavailable, and an older read never replaces a newer one", async () => {
    await mount();
    await read("lost");
    expect(host.querySelector("#state")?.textContent).toBe("unavailable");
    act(() => { void actions.refresh(); void actions.refresh(); });
    const [older, newer] = reads.splice(0);
    newer?.resolve(ok("new"));
    await flush();
    older?.resolve(ok("old"));
    await flush();
    expect(items()).toEqual(["new"]);
    expect(actions.refreshing).toBe(false);
  });

  it("sends one action at a time", async () => {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    let second: unknown = "unset";
    await act(async () => { second = await actions.act(() => settleWrite(defer(writes))); });
    expect(second).toBeNull();
    expect(writes).toHaveLength(1);
  });

  it("reads again after 404 and 409, not after other refusals", async () => {
    await mount();
    await read(ok("a"));
    for (const [status, again] of [[422, 0], [403, 0], [429, 0], [404, 1], [409, 1]] as const) {
      await press(host.querySelector<HTMLElement>("#direct"));
      await write(no(status));
      expect(reads, String(status)).toHaveLength(again);
      await read(ok("a"));
    }
  });
});

describe("a form keyed by formKey", () => {
  const draft = () => host.querySelector<HTMLInputElement>("#draft") as HTMLInputElement;
  async function typeAndSend(answer: AnyAnswer | "lost") {
    await mount();
    await read(ok("a"));
    draft().value = "moj unos";
    await press(host.querySelector<HTMLElement>("#direct"));
    await write(answer);
    expect(draft().value).toBe("moj unos");
  }

  it("starts from what the server holds once the refresh after a success arrives", async () => {
    await typeAndSend(yes);
    await read(ok("s poslužitelja"));
    expect(draft().value).toBe("s poslužitelja");
    draft().value = "nov unos";
    act(() => { void actions.refresh(); });
    await read(ok("c"));
    expect(draft().value).toBe("nov unos");
  });

  it.each([["409", no(409)], ["404", no(404)], ["a lost answer", "lost"]] as const)("keeps the input after %s, also when the refresh brings newer data", async (_, answer) => {
    await typeAndSend(answer);
    await read(ok("tuđe"));
    expect(items()).toEqual(["tuđe"]);
    expect(draft().value).toBe("moj unos");
  });

  it("keeps the input when the refresh after a success fails, and does not take it away at a later refresh", async () => {
    await typeAndSend(yes);
    await read({ kind: "unavailable" });
    draft().value = "nastavak";
    await press(button(t.reload));
    await read(ok("s poslužitelja"));
    expect(items()).toEqual(["s poslužitelja"]);
    expect(draft().value).toBe("nastavak");
  });

  it("starts again also when a newer refresh overtakes the one after the success", async () => {
    await typeAndSend(yes);
    act(() => { void actions.refresh(); });
    await read(ok("prvi"));
    expect(draft().value).toBe("moj unos");
    await read(ok("drugi"));
    expect(draft().value).toBe("drugi");
  });
});

describe("a write whose answer was lost", () => {
  async function lose() {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    await write("lost");
  }

  it("is told as unconfirmed, with the focus on it, and the check never loses the focus", async () => {
    await lose();
    expect(focusText()).toBe(t.unconfirmed);
    await read({ kind: "unavailable" });
    expect(main().textContent).toContain(t.unconfirmed);
    await press(button(t.check));
    expect(button(t.checking)).toBe(document.activeElement);
    await read({ kind: "unavailable" });
    expect(main().textContent).toContain(t.unconfirmed);
    expect(button(t.check)).toBe(document.activeElement);
    await press(button(t.check));
    await read(ok());
    expect(focusText()).toBe(t.checked);
    expect(button(t.check)).toBeUndefined();
  });

  it("an answer to the check does not replace the outcome of a newer action", async () => {
    await lose();
    await read(ok("a"));
    await press(button(t.check));
    await press(host.querySelector<HTMLElement>("#direct"));
    await read(ok("a"));
    await write(yes);
    expect(main().textContent).toContain("Uklonjeno.");
  });

  it("speaks English in the English interface", async () => {
    await mount("en");
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    await write("lost");
    expect(focusText()).toBe(appMessagesEn.actions.unconfirmed);
    expect(button(appMessagesEn.actions.checking)).toBeDefined();
  });
});

describe("the page's own words", () => {
  async function send(answer: AnyAnswer | "lost") {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#direct"));
    await write(answer);
  }
  const alert = () => host.querySelector("[role=alert]");

  it("builds the success from what the server answered", async () => {
    words = { done: (result) => `Uklonjeno: ${(result as { removed?: number }).removed}.` };
    await send({ ok: true, removed: 3 } as AnyAnswer);
    expect(focusText()).toBe("Uklonjeno: 3.");
    expect(alert()).toBeNull();
  });

  it("does not claim a success it cannot read from the answer", async () => {
    words = { done: (result) => (result as unknown as { body: { name: string } }).body.name };
    await send(yes);
    expect(focusText()).toBe(t.unconfirmed);
    await press(host.querySelector<HTMLElement>("#direct"));
    expect(writes).toHaveLength(1);
  });

  it("says an unknown outcome in the page's words, as an alert", async () => {
    words = { unconfirmed: "Ne znamo je li pozivnica poslana. Provjerite popis." };
    await send("lost");
    expect(alert()).toBe(document.activeElement);
    expect(alert()?.textContent).toBe("Ne znamo je li pozivnica poslana. Provjerite popis.");
  });

  it("after an unknown outcome says what to do and that the outcome is not known, never the page's own refusal", async () => {
    words = { refused: () => "Nije spremljeno." };
    await mount();
    await read(ok("a"));
    for (const [status, reason, text] of [[401, undefined, t.afterUnknown.signedOut], [403, undefined, t.afterUnknown.denied], [400, undefined, t.afterUnknown.other], [404, undefined, t.afterUnknown.other], [409, undefined, t.afterUnknown.other], [422, undefined, t.afterUnknown.other]] as const) {
      const outcome = { kind: "refused" as const, status, reason, unconfirmed: true as const };
      await act(async () => { await actions.act(async () => outcome as never, words); });
      await flush();
      expect(alert()?.textContent).toBe(text);
      expect(text).toContain("Nije poznato");
    }
    expect(shownRefusal({ status: 403, reason: "second_factor_required", unconfirmed: true } as never, t)).toBe(t.afterUnknown.secondFactor);
    expect(shownRefusal({ status: 401, reason: undefined } as never, t, () => "Nije spremljeno.")).toBe("Nije spremljeno.");
  });

  it("says a refusal as an alert, and a success after it as a new message that is not one", async () => {
    await send(no(422));
    expect(alert()?.textContent).toBe(t.refused.invalid);
    await press(host.querySelector<HTMLElement>("#direct"));
    expect(alert()).toBeNull();
    await write(yes);
    expect(focusText()).toBe("Uklonjeno.");
    expect(alert()).toBeNull();
  });
});

describe("ConfirmAction", () => {
  const dialog = () => host.querySelector("dialog");
  async function confirmWith(answer: AnyAnswer | "lost") {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#opener"));
    await press(button("Potvrdi"));
    await write(answer);
  }

  it.each([[yes, "Uklonjeno."], ["lost", t.unconfirmed]] as const)("closes on a done or lost write and moves the focus to the message, not the opener", async (answer, text) => {
    await confirmWith(answer);
    expect(dialog()?.open ?? false).toBe(false);
    expect(focusText()).toBe(text);
    await read(ok());
    expect(focusText()).toBe(text);
  });

  it("stays open on a refusal, with the page's words, and says nothing behind the dialog", async () => {
    await confirmWith(no(409));
    expect(dialog()?.open).toBe(true);
    expect(dialog()?.textContent).toContain("Netko je već uklonio stavku.");
    expect(main().textContent?.split("Netko je već uklonio stavku.")).toHaveLength(2);
    await press(button(t.cancel));
    expect(main().textContent).not.toContain("Netko je već uklonio stavku.");
    expect(document.activeElement?.id).toBe("opener");
    await press(host.querySelector<HTMLElement>("#opener"));
    expect(dialog()?.textContent).not.toContain("Netko je već uklonio stavku.");
  });

  it("names the way out as the page asks", async () => {
    cancelLabel = "Zadrži prijavu";
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#opener"));
    expect(button(t.cancel)).toBeUndefined();
    await press(button("Zadrži prijavu"));
    expect(dialog()?.open ?? false).toBe(false);
    expect(writes).toHaveLength(0);
  });

  it("uses the shared words for a refusal the page does not name", async () => {
    await confirmWith(no(403));
    expect(dialog()?.textContent).toContain(t.refused.denied);
  });

  it("Escape closes it, but not while the write is being sent", async () => {
    await mount();
    await read(ok("a"));
    await press(host.querySelector<HTMLElement>("#opener"));
    const escape = () => act(async () => { dialog()?.dispatchEvent(new Event("cancel", { cancelable: true })); });
    await press(button("Potvrdi"));
    await escape();
    await press(button(t.cancel));
    expect(dialog()?.open).toBe(true);
    await write(no(422));
    await escape();
    expect(dialog()?.open ?? false).toBe(false);
    expect(document.activeElement?.id).toBe("opener");
  });
});
