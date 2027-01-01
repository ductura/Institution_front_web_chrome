// @vitest-environment jsdom
// ARH-KLJUC-TEKST-WEB: "Sigurnosni ključ" as it runs in the browser: react-dom/client over a stubbed fetch and key.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { PAGES, SECURITY_KEY, type Page } from "../../../routes";
import { secondFactorMessagesEn } from "../../auth/messages.en";
import { secondFactorMessages } from "../../auth/messages.hr";
import { HostContext } from "../../context";
import { securityKeyMessagesEn } from "./messages.en";
import { securityKeyMessages as t } from "./messages.hr";
import SecurityKeyPage from "./SecurityKeyPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const language = vi.hoisted(() => ({ locale: "hr" as "hr" | "en" }));
vi.mock("../../../i18n", () => ({ useLocale: () => language }));
// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.open = false; };

let root: Root | null = null;
let host: HTMLElement | null = null;

const bytes = (...n: number[]) => new Uint8Array(n).buffer;
const issued = { challenge: "A".repeat(43), rpId: "ductura.example.invalid", timeoutMs: 60000 };
const registration = () => Response.json({ ...issued, purpose: "registration", userHandle: "B".repeat(22) });
const assertion = () => Response.json({ ...issued, purpose: "assertion", allowCredentials: ["AQID"] });
const refusal = (status: number, code: string) => () => Response.json({ code }, { status });

/** Mounts the page, presses the button and returns what the page then announces as an error. */
async function press(name: string, replies: (() => Response)[]): Promise<string | null | undefined> {
  const queue = [...replies];
  vi.stubGlobal("fetch", async () => (queue.shift() ?? refusal(500, "unexpected"))());
  const response = { clientDataJSON: bytes(4), authenticatorData: bytes(6), getAuthenticatorData: () => bytes(6), signature: bytes(8) };
  const key = async () => ({ rawId: bytes(1, 2, 3), response });
  Object.defineProperty(navigator, "credentials", { configurable: true, value: { create: key, get: key } });
  const page = PAGES.find((p) => p.path === SECURITY_KEY) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(SecurityKeyPage)));
  });
  await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === name)!.click(); });
  await vi.waitFor(async () => {
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(host!.querySelector("[role=alert]")).not.toBeNull();
  });
  return host.querySelector("[role=alert]")?.textContent;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  language.locale = "hr";
  Reflect.deleteProperty(navigator, "credentials");
  vi.unstubAllGlobals();
});

it.each([
  ["dodavanje", t.register, "401", [refusal(401, "unauthorized")], t.signedOut],
  ["dodavanje", t.register, "403 zahtjeva", [refusal(403, "origin_mismatch")], t.refused],
  ["dodavanje", t.register, "403 računa", [registration, refusal(403, "forbidden")], t.registerForbidden],
  ["potvrda", t.confirm, "401", [refusal(401, "unauthorized")], t.signedOut],
  ["potvrda", t.confirm, "403 zahtjeva", [refusal(403, "cross_site")], t.refused],
  ["potvrda", t.confirm, "403 ključa", [assertion, refusal(403, "forbidden")], t.confirmForbidden],
])("%s (%s), odgovor %s: vlastita poruka", async (_what, name, _status, replies, message) => {
  expect(await press(name, replies)).toBe(message);
});

it("„morate biti prijavljeni” stoji samo u poruci za 401", async () => {
  const saying = Object.entries(t).filter(([, text]) => text.includes("morate biti prijavljeni")).map(([key]) => key);
  expect(saying).toEqual(["signedOut"]);
  await press(t.register, [registration, refusal(403, "forbidden")]);
  const r = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(r.violations.map((v) => v.id)).toEqual([]);
});

// srv#2327: a recent confirmation before a key is added. Both kinds of server, both languages.
const factor = (totp: "active" | "none", webauthn = false) => () =>
  Response.json({ required: false, totp, webauthn, confirmed: true, recoveryCodesLeft: 10, locked: false });
const added = () => new Response(null, { status: 204 });

/** Mounts the page in `locale`, presses "add" and answers each request in turn; returns what was asked. */
async function add(replies: (() => Response)[], locale: "hr" | "en" = "hr") {
  const queue = [...replies];
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(new URL(String(url), "http://x").pathname.replace("/api/v1/", ""));
    return (queue.shift() ?? refusal(500, "unexpected"))();
  });
  const response = { clientDataJSON: bytes(4), getAuthenticatorData: () => bytes(6) };
  const create = vi.fn(async () => ({ rawId: bytes(1, 2, 3), response }));
  Object.defineProperty(navigator, "credentials", { configurable: true, value: { create } });
  const page = PAGES.find((p) => p.path === SECURITY_KEY) as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const tree = createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: null, institution: null } }, createElement(SecurityKeyPage));
  language.locale = locale;
  await act(async () => { root!.render(tree); });
  const words = locale === "hr" ? t : securityKeyMessagesEn;
  await until(() => [...host!.querySelectorAll("button")].some((b) => b.textContent === words.register));
  await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === words.register)!.click(); });
  return { asked, create, words };
}
const until = (ready: () => boolean) => vi.waitFor(async () => {
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  expect(ready()).toBe(true);
});
const said = (words: string) => () => [...host!.querySelectorAll("[role=status], [role=alert]")].some((p) => p.textContent === words);

it("bez zahtjeva poslužitelja ključ se dodaje kao dosad: bez koda i bez čitanja stanja", async () => {
  const { asked, create, words } = await add([registration, added]);
  await until(said(words.registered));
  expect(asked).toEqual(["auth/webauthn/challenge", "auth/webauthn/registration"]);
  expect(create).toHaveBeenCalledTimes(1);
  expect(document.querySelector("input")).toBeNull();
});

it.each(["hr", "en"] as const)("na zahtjev poslužitelja traži kod pa ponavlja dodavanje (%s)", async (locale) => {
  const { asked, create, words } = await add(
    [registration, refusal(403, "forbidden"), factor("active"), added, registration, added], locale);
  const auth = locale === "hr" ? secondFactorMessages : secondFactorMessagesEn;
  await until(() => document.querySelector("input") !== null);
  expect(document.body.textContent).toContain(auth.stepUp.title);
  expect(create).toHaveBeenCalledTimes(1);
  const input = document.querySelector("input")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "123456");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => { input.form!.requestSubmit(); });
  await until(said(words.registered));
  expect(create).toHaveBeenCalledTimes(2);
  expect(asked.slice(-2)).toEqual(["auth/webauthn/challenge", "auth/webauthn/registration"]);
});

it("odustajanje od koda ne ponavlja dodavanje", async () => {
  const { create, words } = await add([registration, refusal(403, "forbidden"), factor("active")]);
  await until(() => document.querySelector("input") !== null);
  await act(async () => { [...document.querySelectorAll("button")].find((b) => b.textContent === secondFactorMessages.stepUp.cancel)!.click(); });
  await until(said(words.cancelled));
  expect(create).toHaveBeenCalledTimes(1);
});

it.each(["hr", "en"] as const)("bez aktivnog koda ostaje poruka o odbijanju (%s)", async (locale) => {
  const { create, words } = await add([registration, refusal(403, "forbidden"), factor("none")], locale);
  await until(said(words.registerForbidden));
  expect(document.querySelector("input")).toBeNull();
  expect(create).toHaveBeenCalledTimes(1);
});

it("uz već dodan ključ ne traži kod, nego upućuje na potvrdu ključem", async () => {
  const { create, words } = await add([registration, refusal(403, "forbidden"), factor("active", true)]);
  await until(said(words.registerForbidden));
  expect(document.querySelector("input")).toBeNull();
  expect(create).toHaveBeenCalledTimes(1);
});
