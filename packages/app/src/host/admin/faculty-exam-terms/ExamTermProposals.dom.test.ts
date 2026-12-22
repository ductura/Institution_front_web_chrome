// @vitest-environment jsdom
// NF-A-PRIJEDLOZI-ROKOVA-WEB in the browser: react-dom/client over invented answers; the states, the decisions and axe.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { ExamTermProposals } from "./ExamTermProposals";
import { proposalMessages as t } from "./messages.hr";
import type { TermsCall } from "./model";
import { proposal } from "./proposals.fixture";
import { stubCall } from "../../shared/api-call-stub";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
type Reply = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const ok = (status: number, body: unknown): Reply => ({ ok: true, status, body });
const no = (status: number): Reply => ({ ok: false, status, code: "x" });

/** `script` answers per operation in turn; the last answer repeats. Every call is recorded. */
function fake(script: Record<string, Reply[]>) {
  const calls: { op: string; input: unknown }[] = [];
  const call = stubCall<TermsCall>(async (op, input) => {
    calls.push({ op, input });
    const list = script[op] ?? [no(404)];
    const n = calls.filter((c) => c.op === op).length;
    return list[Math.min(n, list.length) - 1]!;
  });
  return { call, calls };
}
async function mount(call: TermsCall) {
  const page = PAGES.find((p) => p.path === "/ustanova/postavke-fakulteta") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(ExamTermProposals, { call: () => call })));
  });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label || b.getAttribute("aria-label") === label) as HTMLButtonElement;
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };
const GET = "institution.faculty-exam-term-proposals.get";
const CONFIRM = "institution.faculty-exam-term-proposals.confirm.post";
const REJECT = "institution.faculty-exam-term-proposals.reject.post";

describe("Prijedlozi ispitnih rokova: stanja", () => {
  it("učitavanje: dok čitanje traje pokazuje poruku stanja, ne prazan popis", async () => {
    let release: (r: Reply) => void = () => {};
    const call = stubCall<TermsCall>(() => new Promise((done) => { release = done; }));
    await mount(call);
    expect(text()).toContain(t.loading);
    expect(text()).not.toContain(t.empty);
    await act(async () => { release(ok(200, { proposals: [] })); });
    await settle();
    expect(text()).toContain(t.empty);
  });
  it("prazno: kaže da nema prijedloga i nema gumba za odluku", async () => {
    await mount(fake({ [GET]: [ok(200, { proposals: [] })] }).call);
    expect(text()).toContain(t.empty);
    expect(host!.querySelectorAll("button")).toHaveLength(0);
  });
  it("greška: nedostupno nije prazno, nudi ponovni pokušaj koji čita opet; 403 ne nudi pokušaj", async () => {
    const f = fake({ [GET]: [no(503), ok(200, { proposals: [proposal()] })] });
    await mount(f.call);
    expect(text()).toContain(t.unavailable);
    expect(text()).not.toContain(t.empty);
    await click(button(t.retry));
    expect(text()).toContain("Zimski redovni rok");
    act(() => root?.unmount()); host?.remove();
    await mount(fake({ [GET]: [no(403)] }).call);
    expect(text()).toContain(t.denied);
    expect(button(t.retry)).toBeUndefined();
  });
  it("popis: pokazuje razdoblje, izvor i cijeli SHA-256", async () => {
    await mount(fake({ [GET]: [ok(200, { proposals: [proposal()] })] }).call);
    expect(text()).toContain("25. 1.–5. 2. 2027.");
    expect(text()).toContain("Redovni rok");
    expect(host!.querySelector("a")?.getAttribute("href")).toBe("https://izmisljeni-fakultet.example.invalid/ispiti");
    expect(host!.querySelector("code")?.textContent).toBe(Array(8).fill("aaaaaaaa").join(" "));
  });
});

describe("Prijedlozi ispitnih rokova: odluke", () => {
  it("potvrda zove confirm s id-em, javlja ishod i ponovno čita popis", async () => {
    const f = fake({ [GET]: [ok(200, { proposals: [proposal()] }), ok(200, { proposals: [] })], [CONFIRM]: [ok(200, { termId: "00000000-0000-4000-8000-0000000000aa" })] });
    await mount(f.call);
    await click(button(t.confirmAria("Zimski redovni rok")));
    expect(f.calls.some((c) => c.op === CONFIRM)).toBe(false);
    expect(host!.querySelector("dialog")?.textContent).toContain(t.confirmBody("Zimski redovni rok", "25. 1.–5. 2. 2027."));
    await click(button(t.confirmConfirm));
    expect(f.calls.filter((c) => c.op === CONFIRM)).toHaveLength(1);
    expect(f.calls.find((c) => c.op === CONFIRM)?.input).toEqual({ params: { proposalId: "00000000-0000-4000-8000-000000000001" } });
    expect(text()).toContain(t.confirmed("Zimski redovni rok"));
    expect(text()).toContain(t.empty);
  });
  it("odbijeno: odbijanje traži dijalog, bez potvrde se ništa ne šalje, a nakon potvrde popis je prazan i ishod izrečen", async () => {
    const f = fake({ [GET]: [ok(200, { proposals: [proposal()] }), ok(200, { proposals: [] })], [REJECT]: [ok(204, null)] });
    await mount(f.call);
    await click(button(t.rejectAria("Zimski redovni rok")));
    expect(host!.querySelector("dialog")?.hasAttribute("open")).toBe(true);
    expect(f.calls.some((c) => c.op === REJECT)).toBe(false);
    await click(button("Odustani"));
    expect(f.calls.some((c) => c.op === REJECT)).toBe(false);
    await click(button(t.rejectAria("Zimski redovni rok")));
    await click(button(t.rejectConfirm));
    expect(f.calls.filter((c) => c.op === REJECT)).toHaveLength(1);
    expect(text()).toContain(t.rejected("Zimski redovni rok"));
    expect(text()).toContain(t.empty);
  });
  it("409 pri potvrdi: sukob je izrečen, prijedlog ostaje; neuspjeh nije potvrda", async () => {
    const f = fake({ [GET]: [ok(200, { proposals: [proposal()] })], [CONFIRM]: [no(409), no(503)] });
    await mount(f.call);
    await click(button(t.confirmAria("Zimski redovni rok")));
    await click(button(t.confirmConfirm));
    expect(text()).toContain(t.conflict);
    expect(text()).not.toContain(t.confirmed("Zimski redovni rok"));
    expect(text()).toContain("Zimski redovni rok");
    await click(button(t.confirmConfirm));
    expect(host!.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement?.textContent).toContain("Nije potvrđeno je li promjena spremljena");
    expect(text()).not.toContain(t.confirmed("Zimski redovni rok"));
    // Nobody knows whether it was written, so the decision is offered again.
    expect(button(t.confirmAria("Zimski redovni rok"))).toBeDefined();
  });
  it("potvrđeno, a popis se ne može ponovno učitati: ishod ostaje i ima fokus, popis je označen kao možda netočan", async () => {
    const f = fake({ [GET]: [ok(200, { proposals: [proposal()] }), no(503), ok(200, { proposals: [] })], [CONFIRM]: [ok(200, { termId: "00000000-0000-4000-8000-0000000000aa" })] });
    await mount(f.call);
    await click(button(t.confirmAria("Zimski redovni rok")));
    await click(button(t.confirmConfirm));
    expect(document.activeElement?.textContent).toBe(t.confirmed("Zimski redovni rok"));
    expect(text()).toContain("Prikaz se nije osvježio");
    expect(text()).not.toContain(t.unavailable);
    // The decision is made: the old row must not offer either decision again.
    expect(button(t.confirmAria("Zimski redovni rok"))).toBeUndefined();
    expect(button(t.rejectAria("Zimski redovni rok"))).toBeUndefined();
    await click(button("Osvježi prikaz"));
    expect(text()).toContain("Prikaz je osvježen.");
    expect(text()).toContain(t.empty);
    expect(text()).not.toContain("Prikaz se nije osvježio");
  });
  it("404 (tuđe ili već riješeno): kaže da prijedlog više ne postoji i osvježava popis, ne javlja odbijanje", async () => {
    const f = fake({ [GET]: [ok(200, { proposals: [proposal()] }), ok(200, { proposals: [] })], [REJECT]: [no(404)] });
    await mount(f.call);
    await click(button(t.rejectAria("Zimski redovni rok")));
    await click(button(t.rejectConfirm));
    expect(text()).toContain(t.gone);
    expect(text()).not.toContain(t.rejected("Zimski redovni rok"));
    expect(f.calls.filter((c) => c.op === GET)).toHaveLength(2);
  });
});

describe("Prijedlozi ispitnih rokova: axe", () => {
  it("nema nalaza s popisom, s otvorenim dijalogom, praznim i greškom", async () => {
    const run = async () => (await axe.run(host!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => v.id);
    await mount(fake({ [GET]: [ok(200, { proposals: [proposal(), proposal({ proposalId: "00000000-0000-4000-8000-000000000002", name: "Pisani dio", granularity: "written_window", parent: { name: "Zimski redovni rok", startsOn: "2027-01-25" }, scopeNote: "Samo pisani dio" })] })] }).call);
    expect(await run()).toEqual([]);
    await click(button(t.rejectAria("Zimski redovni rok")));
    expect(await run()).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    await mount(fake({ [GET]: [ok(200, { proposals: [] })] }).call);
    expect(await run()).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    await mount(fake({ [GET]: [no(503)] }).call);
    expect(await run()).toEqual([]);
  }, 30000);
});
