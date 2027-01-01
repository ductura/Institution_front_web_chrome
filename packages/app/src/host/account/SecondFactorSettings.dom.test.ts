// @vitest-environment jsdom
// IDE-2FA-WEB-LOGIKA in the browser: switching the second factor on (QR, code, recovery codes) and new recovery codes behind the
// extra confirmation, over a fake port; axe on each step.
import axe from "axe-core";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LOCALE_KEY } from "../../i18n";
import { LocaleProvider } from "../../i18n/LocaleProvider";
import { secondFactorMessages as auth } from "../auth/messages.hr";
import type { SecondFactorPort, SecondFactorState, StateRead } from "../auth/second-factor";
import { accountSecondFactorMessages as t } from "./messages.hr";
import { SecondFactorSettings, showsSection } from "./SecondFactorSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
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
async function type(value: string, input = [...document.querySelectorAll<HTMLInputElement>("input")].at(-1)!) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function submit(form = [...document.querySelectorAll("form")].at(-1)!) {
  await act(async () => { form.requestSubmit(); });
  await flush();
}
const violations = async () => (await axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => v.id);

const STATE: SecondFactorState = { required: true, totp: "none", webauthn: false, confirmed: false, recoveryCodesLeft: 0, locked: false };
const SECRET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const URI = `otpauth://totp/Ductura?secret=${SECRET}&issuer=Ductura`;
const CODES = Array.from({ length: 10 }, (_, i) => `ABC${"234567"[i % 6]}-EFGH-IJKL-MN${"AB"[i % 2]}${"CDEFGHIJKL"[i]}`);

function fakePort(reads: StateRead[], change: Partial<SecondFactorPort> = {}) {
  let read = 0;
  const calls: string[] = [];
  const port: SecondFactorPort = {
    read: async () => { calls.push("read"); return reads[Math.min(read++, reads.length - 1)]!; },
    enrol: async () => { calls.push("enrol"); return { kind: "started", secret: SECRET, otpauthUri: URI }; },
    confirmEnrolment: async (code) => { calls.push(`confirm ${code}`); return code === "123456" ? { kind: "codes", codes: CODES } : { kind: "failed", reason: "refused" }; },
    verify: async (code) => { calls.push(`verify ${code}`); return code === "123456" ? { kind: "confirmed" } : { kind: "failed", reason: "refused" }; },
    recover: async () => ({ kind: "failed", reason: "refused" }),
    newRecoveryCodes: async () => { calls.push("new codes"); return { kind: "codes", codes: CODES }; },
    ...change,
  };
  return { port, calls };
}

describe("switching the second factor on", () => {
  it("goes from the QR code and the key, through the first code, to the ten codes shown once", async () => {
    const fake = fakePort([{ kind: "ready", state: STATE }, { kind: "ready", state: { ...STATE, totp: "active", confirmed: true, recoveryCodesLeft: 10 } }]);
    await mount(createElement(SecondFactorSettings, { port: fake.port, studentOnly: false }));
    expect(text()).toContain(t.off);
    expect(await violations()).toEqual([]);
    await click(button(t.start));
    const qr = document.querySelector("svg[role=img]")!;
    expect(qr.getAttribute("aria-label")).toBe(t.qrLabel);
    expect(qr.querySelector("path")!.getAttribute("d")).toMatch(/^M\d+ \d+h/);
    expect(text()).toContain("ABCD EFGH IJKL MNOP QRST UVWX YZ23 4567");
    expect(await violations()).toEqual([]);
    await type("12345");
    await submit();
    expect(text()).toContain(auth.code.totpFormat);
    await type("000000");
    await submit();
    expect(text()).toContain(auth.failure.refused);
    await type("123 456");
    await submit();
    expect([...document.querySelectorAll("ol[aria-label] code")].map((c) => c.textContent)).toEqual(CODES);
    expect(document.activeElement?.textContent).toBe(t.codes.heading);
    expect(text()).not.toContain(SECRET);
    expect(await violations()).toEqual([]);
    await click(button(t.codes.done));
    expect(text()).not.toContain(CODES[0]!);
    expect(text()).toContain(t.on);
    expect(fake.calls).toEqual(["read", "enrol", "confirm 000000", "confirm 123456", "read"]);
  });
  it("refuses a URI that is not the contract's and draws no QR code", async () => {
    const fake = fakePort([{ kind: "ready", state: STATE }], { enrol: async () => ({ kind: "started", secret: SECRET, otpauthUri: "https://drugo.example.invalid/" }) });
    await mount(createElement(SecondFactorSettings, { port: fake.port, studentOnly: false }));
    await click(button(t.start));
    expect(text()).toContain(t.badUri);
    expect(document.querySelector("svg[role=img]")).toBeNull();
  });
  it("says why the server refused to start", async () => {
    const fake = fakePort([{ kind: "ready", state: STATE }], { enrol: async () => ({ kind: "failed", reason: "forbidden" }) });
    await mount(createElement(SecondFactorSettings, { port: fake.port, studentOnly: false }));
    await click(button(t.start));
    expect(text()).toContain(auth.failure.forbidden);
  });
});

describe("new recovery codes", () => {
  const ACTIVE: StateRead = { kind: "ready", state: { ...STATE, totp: "active", confirmed: true, recoveryCodesLeft: 2 } };
  it("asks for a fresh code first and makes them only after it is confirmed", async () => {
    const fake = fakePort([ACTIVE]);
    await mount(createElement(SecondFactorSettings, { port: fake.port, studentOnly: false }));
    expect(text()).toContain(t.on);
    expect(text()).toContain(t.fewCodes);
    await click(button(t.newCodes));
    expect(text()).toContain(auth.stepUp.title);
    expect(fake.calls).toEqual(["read"]);
    await type("123456", document.querySelector<HTMLInputElement>("dialog input")!);
    await submit(document.querySelector<HTMLFormElement>("dialog form")!);
    await flush();
    expect(fake.calls).toEqual(["read", "verify 123456", "new codes"]);
    expect([...document.querySelectorAll("ol[aria-label] code")].map((c) => c.textContent)).toEqual(CODES);
    expect(await violations()).toEqual([]);
  });
  it("makes nothing when the person cancels the confirmation", async () => {
    const fake = fakePort([ACTIVE]);
    await mount(createElement(SecondFactorSettings, { port: fake.port, studentOnly: false }));
    await click(button(t.newCodes));
    await click(button(auth.stepUp.cancel));
    expect(fake.calls).toEqual(["read"]);
    expect(document.querySelector("ol[aria-label]")).toBeNull();
  });
});

describe("the other states", () => {
  it("shows the loading state and then an honest error with a retry, not an empty section", async () => {
    const fake = fakePort([{ kind: "unavailable" }, { kind: "ready", state: STATE }]);
    await mount(createElement(SecondFactorSettings, { port: fake.port, studentOnly: false }));
    expect(text()).toContain(t.unavailable);
    await click(button(t.retry));
    expect(text()).toContain(t.off);
  });
  it("says locked", async () => {
    await mount(createElement(SecondFactorSettings, { port: fakePort([{ kind: "ready", state: { ...STATE, totp: "active", locked: true } }]).port, studentOnly: false }));
    expect(text()).toContain(t.locked);
    expect(document.querySelector("button")).toBeNull();
  });
  it("shows nothing on a server without the routes, and nothing to a student who has nothing to switch", async () => {
    await mount(createElement(SecondFactorSettings, { port: fakePort([{ kind: "absent" }]).port, studentOnly: false }));
    expect(host!.textContent).toBe("");
    act(() => root?.unmount()); host?.remove();
    await mount(createElement(SecondFactorSettings, { port: fakePort([{ kind: "ready", state: { ...STATE, required: false } }]).port, studentOnly: true }));
    expect(host!.textContent).toBe("");
  });
  it("showsSection", () => {
    expect(showsSection({ kind: "ready", state: { ...STATE, required: false } }, true)).toBe(false);
    expect(showsSection({ kind: "ready", state: { ...STATE, required: true } }, true)).toBe(true);
    expect(showsSection({ kind: "ready", state: { ...STATE, required: false, totp: "active" } }, true)).toBe(true);
    expect(showsSection({ kind: "ready", state: { ...STATE, required: false } }, false)).toBe(true);
    expect(showsSection({ kind: "unavailable" }, true)).toBe(false);
    expect(showsSection({ kind: "signedOut" }, false)).toBe(false);
  });
});

describe("IDN-16: the settings in English", () => {
  afterEach(() => window.localStorage.clear());

  it("shows the state, the codes left and the extra confirmation with no Croatian left", async () => {
    window.localStorage.setItem(LOCALE_KEY, "en");
    const { port } = fakePort([{ kind: "ready", state: { ...STATE, totp: "active", confirmed: true, recoveryCodesLeft: 2 } }]);
    await mount(createElement(LocaleProvider, null, createElement(SecondFactorSettings, { port, studentOnly: false })));
    await act(async () => { await vi.dynamicImportSettled(); });
    await flush();
    expect(text()).toContain("Only a few recovery codes are left");
    await click(button("Make new recovery codes"));
    expect(text()).toContain("Confirm it's you");
    expect(text()).not.toMatch(/[čćžšđ]|Odustani|Preostalo/);
  });
});
