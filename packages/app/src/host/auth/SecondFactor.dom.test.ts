// @vitest-environment jsdom
// IDE-2FA-WEB-LOGIKA in the browser: the code at sign-in, the gate's states and the extra confirmation, over a fake port; axe on each.
import axe from "axe-core";
import { act, createElement, useEffect, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../src/client/api.ts";
import { announceSecondFactor, DroppedRequestError } from "../../../../../src/client/second-factor-signal.ts";
import { LOCALE_KEY } from "../../i18n";
import { LocaleProvider } from "../../i18n/LocaleProvider";
import { accountSecondFactorMessages } from "../account/messages.hr";
import { ActionResult, ConfirmAction } from "../shared/actions/ActionResult";
import { useActionList } from "../shared/actions/action-list";
import { settleWrite } from "../shared/actions/write-outcome";
import { CodeEntry } from "./CodeEntry";
import { secondFactorMessages as t } from "./messages.hr";
import { PageCover } from "./PageCover";
import { READ_LIMIT_MS, SecondFactorScreen, useSecondFactorGate } from "./SecondFactorGate";
import type { CodeCheck, SecondFactorPort, SecondFactorState, StateRead } from "./second-factor";
import { useStepUp } from "./StepUp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; the package's Dialog only needs the open attribute.
HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
async function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(node));
  await flush();
}
const text = () => document.body.textContent ?? "";
const button = (name: string) => {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(name));
  if (found === undefined) throw new Error(`no button ${name}`);
  return found;
};
const click = async (el: HTMLElement) => { act(() => { el.click(); }); await flush(); };
async function type(value: string) {
  const input = document.querySelector<HTMLInputElement>("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit() {
  const form = document.querySelector("form")!;
  await act(async () => { form.requestSubmit(); });
  await flush();
}
const violations = async () => (await axe.run(host!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => v.id);

const STATE: SecondFactorState = { required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 9, locked: false };

/** A fake server: reads give the states in turn; codes are checked by `answer`. */
function fakePort(reads: StateRead[], answer: (code: string) => CodeCheck = (code) => code === "123456" || code === "ABCD-EFGH-IJKL-MNOP" ? { kind: "confirmed" } : { kind: "failed", reason: "refused" }) {
  const sent: { route: "verify" | "recover"; code: string }[] = [];
  let read = 0;
  const port: SecondFactorPort = {
    read: async () => reads[Math.min(read++, reads.length - 1)]!,
    enrol: async () => ({ kind: "failed", reason: "unavailable" }),
    confirmEnrolment: async () => ({ kind: "failed", reason: "unavailable" }),
    verify: async (code) => { sent.push({ route: "verify", code }); return answer(code); },
    recover: async (code) => { sent.push({ route: "recover", code }); return answer(code); },
    newRecoveryCodes: async () => ({ kind: "failed", reason: "unavailable" }),
  };
  return { port, sent, reads: () => read };
}

function Gated({ port, active = true }: { port: SecondFactorPort; active?: boolean }) {
  const { gate, recheck } = useSecondFactorGate(active ? "osoba" : null, port);
  if (gate === null) return createElement("p", { role: "status" }, "učitavam");
  if (gate !== "pass") return createElement(SecondFactorScreen, { gate, recheck, port });
  return createElement("main", null, createElement("h1", null, "Stranica ustanove"));
}

describe("CodeEntry", () => {
  it("does not send a code in the wrong form and says what it needs", async () => {
    const { port, sent } = fakePort([]);
    let confirmed = 0;
    await mount(createElement(CodeEntry, { port, onConfirmed: () => { confirmed += 1; } }));
    await type("12 34");
    await submit();
    expect(text()).toContain(t.code.totpFormat);
    expect(document.querySelector("input")!.getAttribute("aria-invalid")).toBe("true");
    expect(sent).toEqual([]);
    expect(confirmed).toBe(0);
  });
  it("says a refused code and keeps it for correcting; a right one confirms", async () => {
    const { port, sent } = fakePort([]);
    let confirmed = 0;
    await mount(createElement(CodeEntry, { port, onConfirmed: () => { confirmed += 1; } }));
    await type("654 321");
    await submit();
    expect(text()).toContain(t.failure.refused);
    expect(document.querySelector("input")!.value).toBe("654 321");
    expect(confirmed).toBe(0);
    expect(await violations()).toEqual([]);
    await type("123456");
    await submit();
    expect(confirmed).toBe(1);
    expect(sent).toEqual([{ route: "verify", code: "654321" }, { route: "verify", code: "123456" }]);
  });
  it("takes a recovery code instead, sent to the recovery route in the server's form", async () => {
    const { port, sent } = fakePort([]);
    let confirmed = 0;
    await mount(createElement(CodeEntry, { port, onConfirmed: () => { confirmed += 1; } }));
    await click(button(t.code.useRecovery));
    expect(text()).toContain(t.code.recoveryLabel);
    await type("abcd efgh ijkl mnop");
    await submit();
    expect(sent).toEqual([{ route: "recover", code: "ABCD-EFGH-IJKL-MNOP" }]);
    expect(confirmed).toBe(1);
  });
  it("says too many attempts", async () => {
    const { port } = fakePort([], () => ({ kind: "failed", reason: "tooMany" }));
    await mount(createElement(CodeEntry, { port, onConfirmed: () => undefined }));
    await type("123456");
    await submit();
    expect(text()).toContain(t.failure.tooMany);
  });
});

describe("the gate at sign-in", () => {
  it("shows the page only after the server says the session is confirmed", async () => {
    const fake = fakePort([{ kind: "ready", state: STATE }, { kind: "ready", state: { ...STATE, confirmed: true } }]);
    await mount(createElement(Gated, { port: fake.port }));
    expect(document.querySelector("h1")!.textContent).toBe(t.gate.title);
    expect(text()).not.toContain("Stranica ustanove");
    expect(await violations()).toEqual([]);
    await type("123456");
    await submit();
    await flush();
    expect(fake.reads()).toBe(2);
    expect(document.querySelector("h1")!.textContent).toBe("Stranica ustanove");
  });
  it("stays on the code when the server still says not confirmed", async () => {
    const fake = fakePort([{ kind: "ready", state: STATE }]);
    await mount(createElement(Gated, { port: fake.port }));
    await type("123456");
    await submit();
    await flush();
    expect(document.querySelector("h1")!.textContent).toBe(t.gate.title);
  });
  it("lets a confirmed session, an account without a second factor and a failed read straight through", async () => {
    for (const read of [
      { kind: "ready", state: { ...STATE, confirmed: true } },
      { kind: "ready", state: { ...STATE, required: false, totp: "none" } },
      { kind: "absent" }, { kind: "unavailable" },
    ] satisfies StateRead[]) {
      await mount(createElement(Gated, { port: fakePort([read]).port }));
      expect(document.querySelector("h1")!.textContent, JSON.stringify(read)).toBe("Stranica ustanove");
      act(() => root?.unmount()); host?.remove();
    }
  });
  it("reads nothing without a session", async () => {
    const fake = fakePort([{ kind: "ready", state: STATE }]);
    await mount(createElement(Gated, { port: fake.port, active: false }));
    expect(fake.reads()).toBe(0);
    expect(document.querySelector("h1")!.textContent).toBe("Stranica ustanove");
  });
  it("says locked, with no code field, and checks again on request", async () => {
    const fake = fakePort([{ kind: "ready", state: { ...STATE, locked: true } }, { kind: "ready", state: STATE }]);
    await mount(createElement(Gated, { port: fake.port }));
    expect(document.querySelector("h1")!.textContent).toBe(t.gate.lockedTitle);
    expect(document.querySelector("input")).toBeNull();
    expect(await violations()).toEqual([]);
    await click(button(t.gate.checkAgain));
    await flush();
    expect(document.querySelector("h1")!.textContent).toBe(t.gate.title);
  });
  it("asks to switch it on when the account requires it and has none", async () => {
    await mount(createElement(Gated, { port: fakePort([{ kind: "ready", state: { ...STATE, totp: "none" } }]).port }));
    expect(text()).toContain(t.gate.enrolLead);
    expect(button("Uključi dvostruku potvrdu")).toBeTruthy();
  });
});

describe("a request the server refuses for the missing second factor (ARH-W1)", () => {
  const OPEN = { kind: "ready", state: { ...STATE, required: false, totp: "none" } } as const satisfies StateRead;
  const ASKS = { kind: "ready", state: STATE } as const satisfies StateRead;
  const CONFIRMED = { kind: "ready", state: { ...STATE, confirmed: true } } as const satisfies StateRead;
  const DOWN = { kind: "unavailable" } as const satisfies StateRead;
  type Api = ReturnType<typeof createApi>;
  const NONE = { params: undefined, query: undefined, body: undefined };

  /** What a page notes of a request that ended with the connection, as one dropped on leaving does. */
  const lost = (error: unknown) => (error instanceof DroppedRequestError ? 0 : -1);
  /** A page that sends its request as soon as it is shown, as most pages do, with an unsent comment and a shortcut. */
  function Page({ api, seen }: { api: Api; seen: { mounted: number; keys: string[]; answers: number[] } }) {
    useEffect(() => {
      seen.mounted += 1;
      const key = (event: KeyboardEvent) => { seen.keys.push(event.key); };
      document.addEventListener("keydown", key);
      void api("profile.me.get", NONE).then((answer) => answer.status, lost).then((status) => seen.answers.push(status));
      return () => document.removeEventListener("keydown", key);
    }, [api, seen]);
    return createElement("main", { id: "main" }, createElement("h1", null, "Stranica ustanove"),
      createElement("label", null, "Komentar", createElement("input", { id: "comment", defaultValue: "" })),
      createElement("dialog", { id: "own", "aria-label": "Prozor stranice" }, createElement("button", null, "U prozoru")));
  }
  function Shell({ port, page, person = "ana", onSignedOut }: { port: SecondFactorPort; page: ReactNode; person?: string | null; onSignedOut?: () => void }) {
    const { gate, shown, checking, recheck } = useSecondFactorGate(person, port, onSignedOut);
    if (person === null) return createElement("p", null, "odjavljeno");
    if (gate === null) return createElement("p", { role: "status" }, "učitavam");
    return createElement(PageCover, { key: person, gate, shown, checking, recheck, port, children: page });
  }
  /** The server refuses with `reason` until `server.open`. */
  async function open(reads: StateRead[], reason?: string, onSignedOut?: () => void) {
    const fake = fakePort(reads);
    const server = { open: false, sent: 0 };
    const seen = { mounted: 0, keys: [] as string[], answers: [] as number[] };
    const api = createApi({
      baseUrl: "https://ductura.example.invalid",
      fetchImpl: async () => {
        server.sent += 1;
        const [status, body] = server.open ? [404, { code: "not_found" }] : [403, { code: "forbidden", ...(reason === undefined ? {} : { reason }) }];
        return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
      },
    });
    const node = (person: string | null) => createElement(Shell, { port: fake.port, person, onSignedOut, page: createElement(Page, { api, seen }) });
    await mount(node("ana"));
    const settle = async () => { for (let turn = 0; turn < 5; turn += 1) await flush(); };
    await settle();
    const ask = async (times = 1) => {
      await act(async () => { for (let n = 0; n < times; n += 1) void api("profile.me.get", NONE).then((answer) => answer.status, lost).then((status) => seen.answers.push(status)); });
      await settle();
    };
    const as = async (person: string | null) => { act(() => root!.render(node(person))); await settle(); };
    return { ...fake, server, seen, ask, as, settle };
  }
  const cover = () => document.querySelector<HTMLDialogElement>("dialog:not(#own)");
  const title = () => (cover() ?? document).querySelector("h1")!.textContent;
  const comment = () => document.querySelector<HTMLInputElement>("#comment")!;
  const giveCode = async (value: string) => {
    const field = cover()!.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { cover()!.querySelector("form")!.requestSubmit(); });
    for (let turn = 0; turn < 5; turn += 1) await flush();
  };

  it("reads the state again and asks for the code, with the focus on the new screen", async () => {
    const page = await open([DOWN, ASKS], "second_factor_required");
    expect(title()).toBe(t.gate.title);
    expect(cover()!.querySelector("input")).not.toBeNull();
    expect(cover()!.querySelector("main")).toBe(document.activeElement);
    expect(document.querySelectorAll("#main")).toHaveLength(1);
    expect(page.reads()).toBe(2);
    expect(await violations()).toEqual([]);
  });
  it("keeps the page and its unsent text under a refused code and a right one, and sends the refused request again once", async () => {
    const page = await open([DOWN, ASKS, CONFIRMED], "second_factor_required");
    comment().value = "Nedovršen komentar";
    const kept = comment();
    const frame = kept.closest<HTMLElement>("div[inert]")!;
    expect(frame.hidden).toBe(true);
    await giveCode("000000");
    expect(cover()!.textContent).toContain(t.failure.refused);
    expect(comment()).toBe(kept);
    page.server.open = true;
    await giveCode("123456");
    expect(cover()).toBeNull();
    expect(comment()).toBe(kept);
    expect(kept.value).toBe("Nedovršen komentar");
    expect(frame.hidden || frame.hasAttribute("inert")).toBe(false);
    expect(page.seen).toMatchObject({ mounted: 1, answers: [404] });
    expect(page.server.sent).toBe(2);
    expect(await violations()).toEqual([]);
  });
  it("keeps the unsent text while the second factor is being switched on, and after", async () => {
    const ENROL = { kind: "ready", state: { ...STATE, totp: "none" } } as const satisfies StateRead;
    const page = await open([DOWN, ENROL, CONFIRMED], "second_factor_enrolment_required");
    Object.assign(page.port, {
      enrol: async () => ({ kind: "started", secret: "A".repeat(32), otpauthUri: `otpauth://totp/Ductura?secret=${"A".repeat(32)}&issuer=Ductura` }),
      confirmEnrolment: async () => ({ kind: "codes", codes: ["ABCD-EFGH-IJKL-MNOP"] }),
    } satisfies Partial<SecondFactorPort>);
    const kept = comment();
    kept.value = "Nedovršen komentar";
    await click(button(accountSecondFactorMessages.start));
    await giveCode("123456");
    expect(cover()!.textContent).toContain("ABCD-EFGH-IJKL-MNOP");
    expect(comment()).toBe(kept);
    page.server.open = true;
    await click(button(accountSecondFactorMessages.codes.done));
    await page.settle();
    expect(cover()).toBeNull();
    expect(comment()).toBe(kept);
    expect(kept.value).toBe("Nedovršen komentar");
    expect(page.seen).toMatchObject({ mounted: 1, answers: [404] });
  });
  it.each([
    ["locked", { kind: "ready", state: { ...STATE, locked: true } }],
    ["unreadable", DOWN],
  ] as const)("keeps the unsent text while the state is %s, and after", async (_, blocked) => {
    const page = await open([DOWN, blocked, blocked, CONFIRMED], "second_factor_required");
    const kept = comment();
    kept.value = "Nedovršen komentar";
    await click(button(t.gate.checkAgain));
    expect(cover()).not.toBeNull();
    page.server.open = true;
    await click(button(t.gate.checkAgain));
    await page.settle();
    expect(cover()).toBeNull();
    expect(comment()).toBe(kept);
    expect([kept.value, page.seen.mounted]).toEqual(["Nedovršen komentar", 1]);
  });
  it("holds an action with its dialog and what is typed in both, sends it once more after the code and says it is done", async () => {
    const fake = fakePort([OPEN, ASKS, CONFIRMED]);
    let confirmed = false;
    let sent = 0;
    const api = createApi({
      baseUrl: "https://ductura.example.invalid",
      fetchImpl: async () => {
        sent += 1;
        return confirmed ? new Response(null, { status: 204 })
          : new Response(JSON.stringify({ code: "forbidden", reason: "second_factor_required" }), { status: 403, headers: { "content-type": "application/json" } });
      },
    });
    function Actions() {
      const [asked, setAsked] = useState(false);
      const list = useActionList(async () => ({ kind: "ok" as const, value: ["stavka"] }));
      const send = () => list.act(() => settleWrite(() => api("notifications.read.post", {
        params: { id: "00000000-0000-4000-8000-000000000001" }, query: undefined, body: undefined })), { done: "Uklonjeno." });
      return createElement("main", null, createElement(ActionResult, { actions: list, hold: asked }),
        createElement("input", { id: "comment" }), createElement("button", { onClick: () => setAsked(true) }, "Ukloni"),
        createElement(ConfirmAction, { actions: list, open: asked, title: "Ukloniti?", confirmLabel: "Potvrdi", onConfirm: send, onClose: () => setAsked(false),
          children: createElement("input", { id: "reason" }) }));
    }
    const settle = async () => { for (let turn = 0; turn < 5; turn += 1) await flush(); };
    await mount(createElement(Shell, { port: fake.port, page: createElement(Actions) }));
    await settle();
    comment().value = "Nedovršen komentar";
    await click(button("Ukloni"));
    const reason = document.querySelector<HTMLInputElement>("#reason")!;
    reason.value = "Razlog";
    await click(button("Potvrdi"));
    await settle();
    const screen = document.querySelector<HTMLElement>(`dialog[aria-label="${t.gate.title}"]`)!;
    expect(screen.contains(document.activeElement)).toBe(true);
    expect(document.querySelector("#reason")).toBe(reason);
    expect([reason.value, comment().value, sent]).toEqual(["Razlog", "Nedovršen komentar", 1]);
    confirmed = true;
    const field = screen.querySelector("input")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "123456");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { screen.querySelector("form")!.requestSubmit(); });
    await settle();
    expect(screen.isConnected).toBe(false);
    expect([comment().value, sent]).toEqual(["Nedovršen komentar", 2]);
    expect(document.activeElement?.textContent).toBe("Uklonjeno.");
  });
  it("gives the focus back to the field the person was writing in", async () => {
    const page = await open([DOWN, CONFIRMED, ASKS, CONFIRMED], "second_factor_required");
    expect(cover()).toBeNull();
    act(() => comment().focus());
    await page.ask();
    expect(cover()!.contains(document.activeElement)).toBe(true);
    page.server.open = true;
    await giveCode("123456");
    expect(document.activeElement).toBe(comment());
  });
  it("never shows the loading screen in place of a page in use", async () => {
    const page = await open([DOWN, ASKS], "second_factor_required");
    let release: (read: StateRead) => void = () => undefined;
    Object.assign(page.port, { read: () => new Promise<StateRead>((done) => { release = done; }) });
    await giveCode("123456");
    expect(text()).not.toContain("učitavam");
    expect(cover()!.textContent).toContain(t.code.checking);
    expect(page.seen.mounted).toBe(1);
    await act(async () => { release(CONFIRMED); });
    await page.settle();
    expect(cover()).toBeNull();
    expect(page.seen.mounted).toBe(1);
  });
  it("keeps the shortcuts of the page and its timed reads quiet under the confirmation", async () => {
    const page = await open([DOWN, ASKS, CONFIRMED], "second_factor_required");
    const press = (target: Element, key: string) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
    press(cover()!.querySelector("input")!, "s");
    expect(page.seen.keys).toEqual([]);
    await page.ask(3);
    expect(page.server.sent).toBe(1);
    page.server.open = true;
    await giveCode("123456");
    // The refused one again, and one for the three equal reads.
    expect(page.server.sent).toBe(3);
    expect(page.seen.answers).toEqual([404, 404, 404, 404]);
    press(comment(), "s");
    expect(page.seen.keys).toEqual(["s"]);
  });
  it("stays above a window the page opens meanwhile", async () => {
    await open([DOWN, ASKS], "second_factor_required");
    const raised = vi.spyOn(cover()!, "showModal");
    await act(async () => { document.querySelector<HTMLDialogElement>("#own")!.showModal(); });
    await flush();
    expect(raised).toHaveBeenCalledTimes(1);
    expect(cover()!.open).toBe(true);
    expect(cover()!.contains(document.activeElement)).toBe(true);
  });
  it("cannot be closed with Escape", async () => {
    await open([DOWN, ASKS], "second_factor_required");
    const cancel = new Event("cancel", { cancelable: true });
    act(() => { cover()!.dispatchEvent(cancel); });
    expect(cancel.defaultPrevented).toBe(true);
    act(() => { cover()!.close(); cover()!.dispatchEvent(new Event("close")); });
    expect(cover()!.open).toBe(true);
  });
  it("asks to switch it on when the server requires that first", async () => {
    await open([OPEN, { kind: "ready", state: { ...STATE, totp: "none" } }], "second_factor_enrolment_required");
    expect(cover()!.textContent).toContain(t.gate.enrolLead);
  });
  it("lets the page be when the newest state asks for nothing, whatever the refusal said", async () => {
    const page = await open([OPEN], "second_factor_required");
    expect(cover()).toBeNull();
    expect([page.seen.mounted, page.reads(), page.server.sent]).toEqual([1, 2, 2]);
  });
  it("says that the state cannot be read, and never shows and refuses the page in turns", async () => {
    const page = await open([DOWN], "second_factor_required");
    expect(cover()!.textContent).toContain(t.gate.unavailable);
    expect([page.seen.mounted, page.reads()]).toEqual([1, 2]);
    expect(await violations()).toEqual([]);
    await click(button(t.gate.checkAgain));
    expect(cover()!.textContent).toContain(t.gate.unavailable);
    expect([page.seen.mounted, page.reads(), page.server.sent]).toEqual([1, 3, 1]);
  });
  it("leaves the page as it is, never taken away, when the state says confirmed after all", async () => {
    const page = await open([CONFIRMED], "second_factor_required");
    expect(cover()).toBeNull();
    expect(title()).toBe("Stranica ustanove");
    // The server refuses the second time as well: that is the page's answer, not another round.
    expect([page.seen.mounted, page.reads(), page.server.sent, page.seen.answers]).toEqual([1, 2, 2, [403]]);
  });
  it("reads the state once for several refusals at the same time", async () => {
    const page = await open([CONFIRMED, CONFIRMED, ASKS], "second_factor_required");
    expect(page.reads()).toBe(2);
    await page.ask(4);
    expect(page.reads()).toBe(3);
    expect(title()).toBe(t.gate.title);
  });
  it("does not start the read again for a refusal that comes while it runs", async () => {
    const page = await open([CONFIRMED], "second_factor_required");
    let started = 0;
    let release: (read: StateRead) => void = () => undefined;
    Object.assign(page.port, { read: () => { started += 1; return new Promise<StateRead>((done) => { release = done; }); } });
    for (let refusal = 0; refusal < 3; refusal += 1) await act(async () => { announceSecondFactor(); });
    expect(started).toBe(1);
    await act(async () => { release(ASKS); });
    expect(title()).toBe(t.gate.title);
    await act(async () => { announceSecondFactor(); });
    expect(started).toBe(1);
  });
  it("forgets the refusal once confirmed: a later read that fails does not cover the page", async () => {
    let recheck = () => undefined as void;
    function Probe({ port }: { port: SecondFactorPort }) {
      const state = useSecondFactorGate("ana", port);
      useEffect(() => { recheck = state.recheck; }, [state.recheck]);
      return createElement("p", null, `stanje ${state.gate}`);
    }
    const fake = fakePort([CONFIRMED, ASKS, CONFIRMED, DOWN]);
    await mount(createElement(Probe, { port: fake.port }));
    act(() => announceSecondFactor());
    await flush();
    expect(text()).toContain("stanje code");
    act(() => recheck());
    await flush();
    expect(text()).toContain("stanje pass");
    act(() => recheck());
    await flush();
    expect(fake.reads()).toBe(4);
    expect(text()).toContain("stanje pass");
  });
  it("removes the page when the person signs out, sends nothing that waited, and starts the next person clean", async () => {
    const page = await open([DOWN, ASKS, DOWN], "second_factor_required");
    comment().value = "Nedovršen komentar";
    await page.ask();
    expect(page.server.sent).toBe(1);
    page.server.open = true;
    await page.as(null);
    expect(text()).toBe("odjavljeno");
    expect(page.server.sent).toBe(1);
    expect(page.seen.answers).toEqual([0, 0]);
    // The state cannot be read for the next person: the old refusal must not count against them.
    await page.as("iva");
    expect(cover()).toBeNull();
    expect(comment().value).toBe("");
    expect(page.seen.mounted).toBe(2);
  });
  it("starts another person with a page of their own when the change comes without a sign-out", async () => {
    const page = await open([DOWN, ASKS, CONFIRMED], "second_factor_required");
    comment().value = "Nedovršen komentar";
    page.server.open = true;
    await page.as("iva");
    expect(cover()).toBeNull();
    expect(comment().value).toBe("");
    expect(page.seen.mounted).toBe(2);
  });
  it("shows the next person no page before their own confirmation, although the one before had it open", async () => {
    const page = await open([CONFIRMED, CONFIRMED, ASKS], undefined);
    await page.as(null);
    await page.as("iva");
    await page.as(null);
    await page.as("ana");
    expect(title()).toBe(t.gate.title);
    expect([cover(), comment()]).toEqual([null, null]);
    expect(page.seen.mounted).toBe(2);
  });
  it("does not uncover the page of a session that has ended, and tells the shell", async () => {
    const ended = vi.fn();
    const page = await open([DOWN, ASKS, { kind: "signedOut" }], "second_factor_required", ended);
    await giveCode("123456");
    expect(ended).toHaveBeenCalledTimes(1);
    expect(cover()).not.toBeNull();
    expect(page.server.sent).toBe(1);
  });
  it("does not react to a 403 for another reason or without one", async () => {
    for (const reason of ["mentorship_not_eligible", undefined]) {
      const page = await open([OPEN], reason);
      expect(cover()).toBeNull();
      expect([page.reads(), page.server.sent]).toEqual([1, 1]);
      act(() => root?.unmount()); host?.remove();
    }
  });
  describe("a read that never ends", () => {
    afterEach(() => { vi.useRealTimers(); });
    const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    it("counts as unavailable, so the page is shown at sign-in and the next refusal is still heard", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      let reads = 0;
      const port: SecondFactorPort = { ...fakePort([]).port, read: () => { reads += 1; return new Promise(() => undefined); } };
      host = document.createElement("div"); document.body.append(host); root = createRoot(host);
      act(() => root!.render(createElement(Shell, { port, page: createElement("h1", null, "Stranica ustanove") })));
      await wait(READ_LIMIT_MS - 1);
      expect(text()).toBe("učitavam");
      await wait(1);
      expect(title()).toBe("Stranica ustanove");
      act(() => announceSecondFactor());
      expect(reads).toBe(2);
      expect(cover()).toBeNull();
      await wait(READ_LIMIT_MS);
      expect(cover()!.textContent).toContain(t.gate.unavailable);
    });
  });
});

describe("the extra confirmation before a sensitive action", () => {
  function Action({ port, done }: { port: SecondFactorPort; done: (confirmed: boolean) => void }) {
    const stepUp = useStepUp(port);
    const [ran, setRan] = useState(0);
    return createElement("div", null, stepUp.dialog,
      createElement("button", { type: "button", onClick: () => void stepUp.confirm().then((ok) => { done(ok); if (ok) setRan((n) => n + 1); }) }, "Osjetljiva radnja"),
      createElement("p", null, `izvedeno ${ran}`));
  }
  it("runs the action only after a confirmed code", async () => {
    const { port, sent } = fakePort([]);
    const answers: boolean[] = [];
    await mount(createElement(Action, { port, done: (ok) => answers.push(ok) }));
    await click(button("Osjetljiva radnja"));
    expect(text()).toContain(t.stepUp.title);
    expect(await violations()).toEqual([]);
    await type("000000");
    await submit();
    expect(text()).toContain(t.failure.refused);
    expect(answers).toEqual([]);
    await type("123456");
    await submit();
    expect(answers).toEqual([true]);
    expect(text()).toContain("izvedeno 1");
    expect(sent.map((s) => s.code)).toEqual(["000000", "123456"]);
  });
  it("does not run the action when the person cancels", async () => {
    const { port, sent } = fakePort([]);
    const answers: boolean[] = [];
    await mount(createElement(Action, { port, done: (ok) => answers.push(ok) }));
    await click(button("Osjetljiva radnja"));
    await click(button(t.stepUp.cancel));
    expect(answers).toEqual([false]);
    expect(text()).toContain("izvedeno 0");
    expect(sent).toEqual([]);
  });
});

describe("IDN-16: the second factor in English", () => {
  afterEach(() => window.localStorage.clear());

  /** The screen under an English interface, once the English words have arrived. */
  async function english(node: ReactNode) {
    window.localStorage.setItem(LOCALE_KEY, "en");
    await mount(createElement(LocaleProvider, null, node));
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();
  }
  const croatian = /[čćžšđ]|Provjeri|Odjava|Odustani/i;

  it("asks for the code in English, with no Croatian left", async () => {
    await english(createElement(SecondFactorScreen, { gate: "code", recheck: () => {}, port: fakePort([]).port }));
    expect(text()).toContain("Two-step verification");
    expect(button("Check code")).toBeDefined();
    expect(text()).not.toMatch(croatian);
    // The focus still comes to the screen, though it was mounted only once its words were here.
    expect(document.activeElement?.tagName).toBe("MAIN");
    expect(await violations()).toEqual([]);
  });

  it("switches the second factor on in English", async () => {
    await english(createElement(SecondFactorScreen, { gate: "enrol", recheck: () => {}, port: { ...fakePort([]).port, enrol: async () => ({ kind: "started" as const, secret: "JBSWY3DPEHPK3PXP", otpauthUri: "otpauth://totp/Ductura?secret=JBSWY3DPEHPK3PXP&issuer=Ductura" }) } }));
    await click(button("Turn on two-step verification"));
    expect(text()).toContain("Scan the QR code");
    expect(text()).not.toMatch(croatian);
  });
});
