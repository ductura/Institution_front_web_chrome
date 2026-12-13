// @vitest-environment jsdom
// PROC-DODATAK-WORD: the task pane mounted in jsdom with a fake Office.js and a fake server, checked with axe.
// Invented text and codes only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms.ts";
import { dodatakWordEn as en } from "../src/messages.en";
import { dodatakWordHr as t } from "../src/messages.hr";
import { charactersOf, Okno } from "../src/Okno";
import { documentOf, type LinkedDocument, type OfficeStart } from "../src/office";
import type { Call } from "../src/posluzitelj";
import { Pane, type Clock } from "../src/stroj";
import { fakeWord } from "./lazni-office";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const stillClock: Clock = { now: () => 0, later: () => () => undefined };

async function mount(options: { language?: string; pairAnswer?: Answer; office?: OfficeStart } = {}) {
  const fake = fakeWord({ text: "Izmišljeni uvod.", language: options.language });
  const pairAnswer = options.pairAnswer ?? { ok: true, status: 200, body: { token: "tok", linkId: "l1", assignmentId: "a1", source: "addin_word" } };
  const sent: unknown[] = [];
  const connect = (doc: LinkedDocument) => new Pane({
    document: doc, storage: null, clock: stillClock,
    pairingCall: () => (async () => pairAnswer) as unknown as Call,
    linkCall: () => (async (_id: string, input: { body: unknown }) => { sent.push(input.body); return { ok: true, status: 201, body: { recordId: "r1", source: "addin_word", receivedAt: "2026-12-13T10:00:00.000Z" } }; }) as unknown as Call,
  });
  const start = async (): Promise<OfficeStart> => options.office ?? { kind: "ready", document: documentOf(fake.office, fake.word) };
  await act(async () => root.render(h(Okno, { start, connect })));
  await act(async () => { await Promise.resolve(); });
  return { fake, sent };
}

async function type(value: string) {
  const input = host.querySelector("input") as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => {
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submit() {
  await act(async () => { (host.querySelector("form") as HTMLFormElement).requestSubmit(); });
  await act(async () => { await Promise.resolve(); });
}

async function axeViolations() {
  const result = await axe.run(host, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return result.violations.map((v) => v.id);
}

describe("the Ductura pane", () => {
  it("asks for the code, explains what is sent, has no sign before pairing, and passes axe", async () => {
    await mount();
    expect(host.querySelector("h1")?.textContent).toBe(t.title);
    expect(host.textContent).toContain(t.pairTitle);
    expect(host.textContent).toContain(t.whatNever);
    expect(host.querySelector("[data-testid=recording-sign]")).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it("says a mistyped code under the field and sends nothing", async () => {
    await mount();
    await type("AB");
    await submit();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.codeInvalid);
    expect(host.querySelector("input")?.getAttribute("aria-invalid")).toBe("true");
    expect(await axeViolations()).toEqual([]);
  });

  it("says a wrong code from the server", async () => {
    await mount({ pairAnswer: { ok: false, status: 404, code: "not_found" } });
    await type("ABCD-EFGH");
    await submit();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.codeWrong);
  });

  it("once paired, shows the sign at the top, the button that ends the link, and passes axe", async () => {
    const { sent } = await mount();
    await type("abcd efgh");
    await submit();
    const sign = host.querySelector("[data-testid=recording-sign]");
    expect(sign?.textContent).toContain(t.recording);
    expect(sign?.getAttribute("role")).toBe("status");
    expect(host.querySelector("main")?.firstElementChild).toBe(sign);
    expect(host.querySelector("form")).toBeNull();
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === t.disconnect)).toBe(true);
    expect(sent).toEqual([]);
    expect(await axeViolations()).toEqual([]);
  });

  it("ends the link only after the confirmation, and then the sign is gone", async () => {
    await mount();
    await type("ABCDEFGH");
    await submit();
    const end = [...host.querySelectorAll("button")].find((b) => b.textContent === t.disconnect)!;
    await act(async () => end.click());
    expect(host.querySelector("dialog")?.open).toBe(true);
    expect(host.querySelector("[data-testid=recording-sign]")).not.toBeNull();
    const confirm = [...host.querySelectorAll("dialog button")].find((b) => b.textContent === t.disconnect)!;
    await act(async () => (confirm as HTMLButtonElement).click());
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("[data-testid=recording-sign]")).toBeNull();
    expect(host.textContent).toContain(t.endedHere);
  });

  it("speaks English to an English Word", async () => {
    await mount({ language: "en-US" });
    expect(host.textContent).toContain(en.pairTitle);
    expect(host.querySelector("main")?.getAttribute("lang")).toBe("en");
  });

  it("outside Word says it works only in Word", async () => {
    await mount({ office: { kind: "notWord" } });
    expect(host.textContent).toContain(t.notWordTitle);
    expect(host.querySelector("form")).toBeNull();
    expect(await axeViolations()).toEqual([]);
  });

  it("counts characters with the Croatian plural", () => {
    expect(charactersOf(t, 1)).toBe("1 znak");
    expect(charactersOf(t, 3)).toBe("3 znaka");
    expect(charactersOf(t, 12)).toBe("12 znakova");
    expect(charactersOf(t, 21)).toBe("21 znak");
    expect(charactersOf(en, 1)).toBe("1 character");
  });
});

describe("the texts", () => {
  it("have the same keys and placeholders in Croatian and English", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(t).sort());
    for (const key of Object.keys(t) as (keyof typeof t)[]) expect({ key, n: en[key].includes("{n}") }).toEqual({ key, n: t[key].includes("{n}") });
  });

  it("hold no forbidden term in either language (messages.en.ts is outside the repository scan's globs)", () => {
    // The check itself finds a term (else it would pass on anything).
    expect(findForbiddenTerms("Your work is saved", "en")).not.toEqual([]);
    for (const [key, text] of Object.entries(t)) expect({ key, found: findForbiddenTerms(text, "hr").map((f) => f.entry) }).toEqual({ key, found: [] });
    for (const [key, text] of Object.entries(en)) expect({ key, found: findForbiddenTerms(text, "en").map((f) => f.entry) }).toEqual({ key, found: [] });
  });
});
