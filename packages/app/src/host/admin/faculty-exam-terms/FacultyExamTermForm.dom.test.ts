// @vitest-environment jsdom
// ARH-W2: entering and withdrawing an exam period; the outcome and the entry outlive a failed answer or reread.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { stubCall } from "../../shared/api-call-stub";
import { FacultyExamTermForm } from "./FacultyExamTermForm";
import { MESSAGES_HR as t, type TermsCall } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

type Reply = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const ok = (status: number, body: unknown = null): Reply => ({ ok: true, status, body });
const no = (status: number): Reply => ({ ok: false, status, code: "x" });
const GET = "institution.faculty-exam-terms.second.get";
const POST = "institution.faculty-exam-terms.second.post";
const DELETE = "institution.faculty-exam-terms.delete";
const NAME = "Zimski ogledni rok";
const list = ok(200, { terms: [{ termId: "00000000-0000-4000-8000-000000000001", parentTermId: null, name: NAME, startsOn: "2027-02-01", endsOn: "2027-02-26", kind: "regular", granularity: "period", sourceUrl: "https://izmisljeni-fakultet.example.invalid/ispiti", scopeNote: null }] });

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const text = () => host!.textContent ?? "";
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };
const buttons = (label: string) => [...host!.querySelectorAll("button")].filter((b) => b.textContent === label || b.getAttribute("aria-label") === label);
const button = (label: string) => buttons(label).at(-1) as HTMLButtonElement;

/** The last answer of an operation repeats. */
async function mount(script: Record<string, (Reply | Promise<Reply>)[]>, dialog: boolean) {
  const calls: { op: string; input: unknown }[] = [];
  const call = stubCall<TermsCall>(async (op, input) => {
    calls.push({ op, input });
    const replies = script[op] ?? [no(404)];
    return replies[Math.min(calls.filter((c) => c.op === op).length, replies.length) - 1]!;
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const stable = () => call;
  await act(async () => { root!.render(createElement(FacultyExamTermForm, { call: stable, dialog })); });
  await settle();
  return calls;
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const field = (label: string) => {
  const l = [...host!.querySelectorAll("label")].find((x) => x.textContent?.startsWith(label))!;
  return document.getElementById(l.htmlFor) as HTMLInputElement | HTMLSelectElement;
};
async function type(label: string, value: string) {
  const el = field(label);
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
}
const inDialog = (label: string) => [...host!.querySelectorAll<HTMLButtonElement>("dialog[open] button")].find((b) => b.textContent === label)!;
async function fill(dialog: boolean) {
  if (dialog) await click(button(t.add));
  await type(t.name, "Ogledni predrok");
  await type(t.startsOn, "18. 1. 2027.");
  await type(t.endsOn, "22. 1. 2027.");
  await type(t.kind, "preterm");
  await type(t.sourceUrl, "https://izmisljeni-fakultet.example.invalid/ispiti");
}

describe.each([true, false])("Ispitni rok fakulteta: unos (dijalog: %s)", (dialog) => {
  it("upisan, a popis se ne može ponovno učitati: jedna poruka kaže da je upisan i ima fokus", async () => {
    await mount({ [GET]: [list, no(503)], [POST]: [ok(201, { termId: "x" })] }, dialog);
    await fill(dialog);
    await click(button(t.add));
    expect(document.activeElement?.textContent).toBe(t.saved);
    expect(text()).toContain("Prikaz se nije osvježio");
    expect(text()).toContain(NAME);
    expect(text()).not.toMatch(/nije uspio|Nije potvrđeno/);
  });
  it("503 pri upisu: ishod je nepoznat, unos ostaje, a poruka stoji jednom", async () => {
    const calls = await mount({ [GET]: [list], [POST]: [no(503), ok(201, { termId: "x" })] }, dialog);
    await fill(dialog);
    await click(button(t.add));
    expect(text().split(t.saveUnconfirmed)).toHaveLength(2);
    expect(document.activeElement?.textContent).toContain("isti rok neće se upisati dvaput");
    expect(host!.querySelector("dialog[open]")).toBeNull();
    if (dialog) await click(buttons(t.add)[0]!);
    expect(field(t.name).value).toBe("Ogledni predrok");
    await click(button(t.add));
    const posts = calls.filter((c) => c.op === POST);
    expect(posts).toHaveLength(2);
    expect(posts[1]).toEqual(posts[0]);
    expect(text()).toContain(t.saved);
    expect(text()).not.toContain("Nije potvrđeno");
  });
  it("upisan, popis se ne osvježi, pa nov unos dobije 409: nov unos ostaje i kad se popis poslije osvježi", async () => {
    await mount({ [GET]: [list, no(503), list], [POST]: [ok(201, { termId: "x" }), no(409)] }, dialog);
    await fill(dialog);
    await click(button(t.add));
    if (dialog) await click(buttons(t.add)[0]!);
    expect(field(t.name).value).toBe("");
    if (dialog) await click(inDialog("Odustani"));
    await fill(dialog);
    await click(button(t.add));
    expect(text()).toContain(t.conflict);
    expect(text()).not.toContain("Prikaz se nije osvježio");
    expect(field(t.name).value).toBe("Ogledni predrok");
    expect(field(t.kind).value).toBe("preterm");
  });
  it("dok upis traje polja su zaključana, a nakon odbijanja unos ostaje i opet je otvoren", async () => {
    let answer!: (reply: Reply) => void;
    const held = new Promise<Reply>((done) => { answer = done; });
    await mount({ [GET]: [list], [POST]: [held] }, dialog);
    await fill(dialog);
    const labels = [t.name, t.startsOn, t.endsOn, t.kind, t.sourceUrl];
    await click(button(t.add));
    expect(labels.filter((label) => !field(label).disabled)).toEqual([]);
    await act(async () => { answer(no(409)); });
    await settle();
    expect(labels.filter((label) => field(label).disabled)).toEqual([]);
    expect(field(t.name).value).toBe("Ogledni predrok");
  });
});

describe("Ispitni rok fakulteta: popis i povlačenje", () => {
  it("popis koji se ne učita ne govori o unosu i nudi ponovni pokušaj", async () => {
    await mount({ [GET]: [no(503), list] }, true);
    expect(text()).toContain("Upisani rokovi trenutačno se ne mogu učitati.");
    expect(text()).not.toMatch(/[Uu]nos nije uspio/);
    await click(button("Pokušaj ponovno"));
    expect(text()).toContain(NAME);
  });
  it("povlačenje za cijeli fakultet traži potvrdu; ishod ostaje i kad se popis ne osvježi", async () => {
    const calls = await mount({ [GET]: [list, no(503)], [DELETE]: [ok(204)] }, true);
    await click(button(`${t.withdraw}: ${NAME}`));
    expect(calls.some((c) => c.op === DELETE)).toBe(false);
    await click(inDialog("Zadrži rok"));
    expect(calls.some((c) => c.op === DELETE)).toBe(false);
    await click(button(`${t.withdraw}: ${NAME}`));
    await click(button(t.withdrawConfirm));
    expect(calls.filter((c) => c.op === DELETE)).toHaveLength(1);
    expect(document.activeElement?.textContent).toBe(t.withdrawn(NAME));
    expect(text()).toContain("Prikaz se nije osvježio");
    expect(button(`${t.withdraw}: ${NAME}`)).toBeUndefined();
  });
  it("503 pri povlačenju: ishod je nepoznat i stoji uz popis, a povlačenje se može ponoviti; 404 kaže da roka više nema i osvježava popis", async () => {
    const calls = await mount({ [GET]: [list, list, ok(200, { terms: [] })], [DELETE]: [no(503), no(404)] }, true);
    await click(button(`${t.withdraw}: ${NAME}`));
    await click(button(t.withdrawConfirm));
    expect(host!.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement?.textContent).toBe(t.withdrawUnconfirmed(NAME));
    expect(text()).not.toContain(t.withdrawn(NAME));
    await click(button(`${t.withdraw}: ${NAME}`));
    await click(button(t.withdrawConfirm));
    expect(text()).toContain(t.withdrawGone);
    expect(text()).toContain(t.empty);
    expect(calls.filter((c) => c.op === GET)).toHaveLength(3);
  });
});
