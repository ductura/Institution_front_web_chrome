// @vitest-environment jsdom
// NF-N-PRIGOVOR-WEB: the student's objection card in jsdom with a test double for the client. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { objectionHr as t } from "./messages.hr";
import { ObjectionPanel } from "./ObjectionPanel";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const P1 = "00000000-0000-4000-8000-0000000000a1";
const row = (over: Record<string, unknown> = {}) => ({
  id: "00000000-0000-4000-8000-0000000000b1", publicationId: P1, criterionId: "tema", nodeId: null, text: "Ne slažem se s razinom.",
  state: "received", answer: null, correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null, ...over,
});
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const OPEN = { publicationId: P1, openUntil: "2026-12-20T22:59:59.000Z", open: true };
const CRITERIA = [{ id: "tema", title: "Tema" }, { id: "arg", title: "Argument" }];

describe("ObjectionPanel", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: unknown, onSignedOut = vi.fn()) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(ObjectionPanel, { documentId: "d1", call: call as never, criteria: CRITERIA, onSignedOut })));
    await settle();
    return { host, onSignedOut };
  };
  const type = async (el: HTMLTextAreaElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const send = () => [...document.querySelectorAll("button")].find((b) => b.textContent === t.file) as HTMLButtonElement | undefined;
  const client = (reads: unknown, post?: (input: { body: unknown }) => unknown) => vi.fn(async (id: string, input: { body: unknown }) => {
    if (id === "student.assessment-objections.get") return reads;
    return post!(input);
  });

  it("while the period is open it shows the date, the state in words and a form; the objection is added only after the server answers", async () => {
    const call = client(ok({ window: OPEN, objections: [] }), ({ body }) => ok({ objection: row({ ...(body as object), criterionId: (body as { criterionId: string | null }).criterionId }) }, 201));
    const { host } = await mount(call);
    expect(host.querySelector("[data-testid=objection-window]")?.textContent).toMatch(/Prigovor možete uložiti do 20\.12\.2026\. u 23:59\./);
    expect(host.querySelector("[data-testid=objection-none]")?.textContent).toBe(t.none);
    expect(send()?.disabled).toBe(true);
    await type(host.querySelector("textarea")!, "Ne slažem se s razinom.");
    expect(send()?.disabled).toBe(false);
    await act(async () => { send()!.click(); });
    await settle();
    expect(call).toHaveBeenLastCalledWith("student.assessment-objection.post", expect.objectContaining({ params: { documentId: "d1" }, body: { publicationId: P1, text: "Ne slažem se s razinom.", criterionId: null, nodeId: null } }));
    expect(host.querySelector("[data-testid=objection-state]")?.textContent).toBe(`${t.stateLabel}: ${t.states.received}.`);
    expect(host.querySelector("[data-testid=objection-message]")?.textContent).toBe(t.filed);
    expect(host.querySelector("textarea")?.value).toBe("");
  });

  it("a refused or unproven filing adds nothing and says so", async () => {
    const call = client(ok({ window: OPEN, objections: [] }), () => ({ ok: false, status: 503, code: "unavailable" }));
    const { host } = await mount(call);
    await type(host.querySelector("textarea")!, "Tekst prigovora.");
    await act(async () => { send()!.click(); });
    await settle();
    expect(host.querySelector("[data-testid=objection-item]")).toBeNull();
    expect(host.textContent).toContain(t.failed);
    expect(host.querySelector("textarea")?.value).toBe("Tekst prigovora.");
  });

  it("after the period there is no form and no button, only the explanation; a 409 not_open turns an open card into it", async () => {
    const closed = await mount(client(ok({ window: { ...OPEN, open: false }, objections: [row()] })));
    expect(closed.host.querySelector("[data-testid=objection-closed]")?.textContent).toMatch(/Rok za prigovor istekao je 20\.12\.2026\./);
    expect(closed.host.querySelector("form")).toBeNull();
    expect(send()).toBeUndefined();
    expect(closed.host.querySelector("[data-testid=objection-item]")).not.toBeNull();
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const late = await mount(client(ok({ window: OPEN, objections: [] }), () => ({ ok: false, status: 409, code: "not_open" })));
    await type(late.host.querySelector("textarea")!, "Kasno.");
    await act(async () => { send()!.click(); });
    await settle();
    expect(late.host.querySelector("[data-testid=objection-closed]")?.textContent).toBe(t.closedNow);
    expect(late.host.querySelector("form")).toBeNull();
  });

  it("shows each objection by its state in words, the answer of the teacher, and the objections alphabetically by criterion", async () => {
    const answered = row({ id: "00000000-0000-4000-8000-0000000000b2", criterionId: "arg", state: "corrected", answer: "Procjena je ispravljena.", answeredAt: "2026-12-12T09:00:00.000Z", correctedPublicationId: P1 });
    const { host } = await mount(client(ok({ window: { ...OPEN, open: false }, objections: [row(), answered] })));
    const items = [...host.querySelectorAll("[data-testid=objection-item]")];
    expect(items.map((i) => i.querySelector("strong")?.textContent)).toEqual(["Argument", "Tema"]);
    expect(items[0]!.querySelector("[data-testid=objection-state]")?.textContent).toBe(`${t.stateLabel}: ${t.states.corrected}.`);
    expect(items[0]!.querySelector("[data-testid=objection-answer]")?.textContent).toContain("Procjena je ispravljena.");
    expect(items[1]!.querySelector("[data-testid=objection-answer]")).toBeNull();
    expect(host.textContent).not.toMatch(/%|\bbod|zbroj/i);
  });

  it("an unavailable read is an alert with a retry, never an empty list; a 401 goes to sign-in; a 404 reads as gone", async () => {
    const call = vi.fn().mockResolvedValueOnce({ ok: false, status: 503, code: "unavailable" }).mockResolvedValue(ok({ window: OPEN, objections: [] }));
    const { host } = await mount(call);
    expect(host.querySelector("[data-testid=objection-state] [role=alert]")?.textContent).toBe(t.unavailable);
    expect(host.querySelector("[data-testid=objection-none]")).toBeNull();
    await act(async () => { (host.querySelector("[data-testid=objection-state] a, [data-testid=objection-state] button") as HTMLElement).click(); });
    await settle();
    expect(host.querySelector("[data-testid=objection-none]")).not.toBeNull();
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const out = await mount(vi.fn(async () => ({ ok: false, status: 401, code: "unauthorized" })));
    expect(out.onSignedOut).toHaveBeenCalledTimes(1);
    expect(out.host.innerHTML).toBe("");
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const gone = await mount(vi.fn(async () => ({ ok: false, status: 404, code: "not_found" })));
    expect(gone.host.querySelector("[data-testid=objection-state]")?.textContent).toBe(t.gone);
  });

  it("sends one request for a double click", async () => {
    let release!: (v: unknown) => void;
    const call = client(ok({ window: OPEN, objections: [] }), () => new Promise((r) => { release = r; }));
    const { host } = await mount(call);
    await type(host.querySelector("textarea")!, "Tekst.");
    await act(async () => { send()!.click(); send()?.click(); });
    expect(call.mock.calls.filter(([id]) => id === "student.assessment-objection.post")).toHaveLength(1);
    await act(async () => { release(ok({ objection: row({ text: "Tekst." }) }, 201)); });
    await settle();
  });
});
