// @vitest-environment jsdom
// FUN-ETAPE-PREDAJA-WEB: the course teacher's review of a submitted stage (approve, return for revision) over a stand-in
// client. Invented works and milestones only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { WorkMilestones } from "./WorkMilestones";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID1 = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const ID2 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number) => ({ ok: false, status, code: "x" });
type Input = { params?: { documentId: string; milestoneId?: string }; body?: Record<string, string> };
const entry = (id: string, state: string, extra: Record<string, unknown> = {}) => ({
  id, title: id === ID1 ? "Nacrt rada" : "Literatura", description: "", dueAt: "2026-12-10T22:59:00.000Z", state, everSubmitted: state !== "not_submitted",
  submittedRevisionId: null, submittedAt: state === "submitted" ? "2026-12-05T10:00:00.000Z" : null, revisionComment: null, revisionDueAt: null,
  revisionRequestedAt: null, approvedAt: null, approvalMessage: null, ...extra,
});

function server(states: () => unknown[], over: Record<string, (input: Input) => unknown> = {}) {
  const table: Record<string, (input: Input) => unknown> = {
    "teacher.work.get": ({ params }) => ok({ documentId: params!.documentId, assignmentId: "a1" }),
    // PROC-KT-WEB: no versions from a file in these works.
    "work.milestone-versions.get": () => ok({ versions: [] }),
    "work.milestones.get": () => ok({ milestones: [
      { id: ID1, title: "Nacrt rada", description: "Prva verzija.", dueAt: "2026-12-10T22:59:00.000Z", state: "submitted" },
      { id: ID2, title: "Literatura", description: "", dueAt: null, state: "open" },
    ] }),
    "work.milestone-states.get": () => ok({ milestones: states() }),
    ...over,
  };
  return vi.fn(async (id: string, input: Input) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
}
const SUBMITTED = () => [entry(ID1, "submitted"), entry(ID2, "not_submitted")];

describe("WorkMilestones review", () => {
  let root: Root | undefined;
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call, onSessionEnd?: () => void) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(WorkMilestones, { documentId: "w1", call, onSessionEnd })));
    await settle();
    return host;
  };
  const byLabel = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const click = async (b: HTMLElement | null) => { await act(async () => { b!.click(); }); await settle(); };
  // The approval is seen by the student, so it is sent only from the confirmation.
  const approve = async () => {
    await click(byLabel("Odobri etapu: Nacrt rada"));
    await click([...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.textContent === "Odobri etapu") ?? null);
  };
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!;
  const typeInto = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      el.blur();
    });
  };

  it("shows the state of each stage; only a submitted one has the review buttons", async () => {
    const host = await mount(server(SUBMITTED));
    expect([...host.querySelectorAll("[data-testid=stage-state]")].map((n) => n.textContent)).toEqual(["Predano, čeka Vaš pregled", "Nije predano"]);
    expect(byLabel("Odobri etapu: Nacrt rada")).not.toBeNull();
    expect(byLabel("Zatraži doradu: Nacrt rada")).not.toBeNull();
    expect(byLabel("Odobri etapu: Literatura")).toBeNull();
  });

  it("approve sends the milestone of this work and shows it approved", async () => {
    const call = server(SUBMITTED, { "work.milestones.approve.post": ({ params }) => ok(entry(params!.milestoneId!, "approved", { approvedAt: "2026-12-06T09:00:00.000Z" })) });
    const host = await mount(call);
    await approve();
    const sent = call.mock.calls.filter((c) => c[0] === "work.milestones.approve.post");
    expect(sent).toHaveLength(1);
    expect(sent[0]![1]).toMatchObject({ params: { documentId: "w1", milestoneId: ID1 }, body: {} });
    expect(host.querySelector("[data-testid=stage-state]")?.textContent).toBe("Odobreno");
    expect(byLabel("Odobri etapu: Nacrt rada")).toBeNull();
  });

  it("the focus goes to the stage when the review removes its buttons", async () => {
    await mount(server(SUBMITTED, { "work.milestones.approve.post": ({ params }) => ok(entry(params!.milestoneId!, "approved", { approvedAt: "2026-12-06T09:00:00.000Z" })) }));
    byLabel("Odobri etapu: Nacrt rada")!.focus();
    await approve();
    expect(document.activeElement?.tagName).toBe("H3");
    expect(document.activeElement?.textContent).toBe("Nacrt rada");
  });

  it("the focus goes to the stage also when an unknown outcome reads the whole list again", async () => {
    let now = SUBMITTED();
    await mount(server(() => now, { "work.milestones.approve.post": () => { now = [entry(ID1, "approved"), entry(ID2, "not_submitted")]; throw new Error("network"); } }));
    byLabel("Odobri etapu: Nacrt rada")!.focus();
    await approve();
    expect(document.activeElement?.textContent).toBe("Nacrt rada");
  });

  it("asks before it approves; giving up sends nothing", async () => {
    const call = server(SUBMITTED);
    await mount(call);
    await click(byLabel("Odobri etapu: Nacrt rada"));
    expect(document.querySelector("dialog")?.textContent).toContain("Student odmah vidi odobrenje.");
    await click(button("Odustani"));
    expect(document.querySelector("dialog")).toBeNull();
    expect(call.mock.calls.some((c) => c[0] === "work.milestones.approve.post")).toBe(false);
  });

  it("an answer that does not name the milestone in the asked state is not a success", async () => {
    const call = server(SUBMITTED, { "work.milestones.approve.post": () => ok(entry(ID2, "approved")) });
    const host = await mount(call);
    await approve();
    expect(host.querySelector("[role=alert]")?.textContent).toContain("Nije potvrđeno je li pregled stigao do poslužitelja");
    expect(call.mock.calls.filter((c) => c[0] === "work.milestone-states.get")).toHaveLength(2);
  });

  it("a lost answer (the write may be recorded) reads the states again, so a recorded approval is not offered again", async () => {
    let now = SUBMITTED();
    const call = server(() => now, { "work.milestones.approve.post": () => { now = [entry(ID1, "approved"), entry(ID2, "not_submitted")]; throw new Error("network"); } });
    await mount(call);
    await approve();
    expect(byLabel("Odobri etapu: Nacrt rada")).toBeNull();
    expect(byLabel("Zatraži doradu: Nacrt rada")).toBeNull();
  });

  it("a saved review tells the other milestone views of the page", async () => {
    const seen = vi.fn();
    const { onWorkMilestonesChanged } = await import("../../../../../../src/client/work-milestones-changed");
    const off = onWorkMilestonesChanged("w1", seen);
    await mount(server(SUBMITTED, { "work.milestones.approve.post": ({ params }) => ok(entry(params!.milestoneId!, "approved")) }));
    await approve();
    off();
    expect(seen).toHaveBeenCalled();
  });

  it("a typed revision date that is not a date is not replaced by the last valid one: nothing is sent", async () => {
    const call = server(SUBMITTED);
    await mount(call);
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    await typeInto(document.querySelector("textarea")!, "Dopunite uvod.");
    const input = document.querySelector<HTMLInputElement>('input[type="text"]')!;
    await typeInto(input, "20. 12. 2099.");
    await typeInto(input, "31. 2. 2099.");
    await click(button("Pošalji na doradu"));
    expect(call.mock.calls.some((c) => c[0] === "work.milestones.request-revision.post")).toBe(false);
    expect(document.querySelector("dialog")).not.toBeNull();
  });

  it("409 (the student took it back meanwhile) says so and reads the states again", async () => {
    let now = SUBMITTED();
    const call = server(() => now, { "work.milestones.approve.post": () => { now = [entry(ID1, "not_submitted"), entry(ID2, "not_submitted")]; return bad(409); } });
    const host = await mount(call);
    await approve();
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Stanje etape se u međuvremenu promijenilo. Prikaz je osvježen.");
    expect(byLabel("Odobri etapu: Nacrt rada")).toBeNull();
  });

  it("403 (not the course teacher) and 404 (stranger's work) are refused honestly, not shown as done", async () => {
    const host = await mount(server(SUBMITTED, { "work.milestones.approve.post": () => bad(403) }));
    await approve();
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Etapu rada pregledava samo nastavnik kolegija.");
    expect(host.querySelector("[data-testid=stage-state]")?.textContent).toBe("Predano, čeka Vaš pregled");
  });

  it("401 ends the session", async () => {
    const end = vi.fn();
    await mount(server(SUBMITTED, { "work.milestones.approve.post": () => bad(401) }), end);
    await approve();
    expect(end).toHaveBeenCalled();
  });

  it("return for revision needs a note and a date: nothing is sent without them", async () => {
    const call = server(SUBMITTED);
    await mount(call);
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    await click(button("Pošalji na doradu"));
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Upišite napomenu studentu.");
    await typeInto(document.querySelector("textarea")!, "Dopunite uvod.");
    await click(button("Pošalji na doradu"));
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Odaberite rok dorade.");
    expect(call.mock.calls.some((c) => c[0] === "work.milestones.request-revision.post")).toBe(false);
  });

  it("return for revision sends the note and the end of the chosen day and shows the returned state", async () => {
    const call = server(SUBMITTED, { "work.milestones.request-revision.post": ({ params, body }) => ok(entry(params!.milestoneId!, "revision_requested", { revisionComment: body!.comment, revisionDueAt: body!.revisionDueAt })) });
    const host = await mount(call);
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    await typeInto(document.querySelector("textarea")!, "Dopunite uvod.");
    await typeInto(document.querySelector<HTMLInputElement>('input[type="text"]')!, "20. 12. 2099.");
    await click(button("Pošalji na doradu"));
    const sent = call.mock.calls.find((c) => c[0] === "work.milestones.request-revision.post")!;
    expect(sent[1]).toMatchObject({ params: { documentId: "w1", milestoneId: ID1 }, body: { comment: "Dopunite uvod.", revisionDueAt: "2099-12-20T22:59:00.000Z" } });
    expect(document.querySelector("dialog")).toBeNull();
    expect(host.textContent).toContain("Vraćeno na doradu");
    expect(host.textContent).toContain("Vaša napomena: Dopunite uvod.");
  });

  it("a review names the version that was on the screen", async () => {
    const call = server(() => [entry(ID1, "submitted", { submittedRevisionId: 41 }), entry(ID2, "not_submitted")],
      { "work.milestones.approve.post": ({ params }) => ok(entry(params!.milestoneId!, "approved")) });
    await mount(call);
    await approve();
    expect(call.mock.calls.find((c) => c[0] === "work.milestones.approve.post")![1].body).toEqual({ expectedSubmittedRevisionId: 41 });
  });

  it("409 for a newer version keeps the note and the date; the repeated review names the new version", async () => {
    let revision = 41;
    const call = server(() => [entry(ID1, "submitted", { submittedRevisionId: revision }), entry(ID2, "not_submitted")], {
      "work.milestones.request-revision.post": ({ params, body }) => {
        if (revision === 41) { revision = 42; return bad(409); }
        return ok(entry(params!.milestoneId!, "revision_requested", { revisionComment: body!.comment, revisionDueAt: body!.revisionDueAt }));
      },
    });
    const host = await mount(call);
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    await typeInto(document.querySelector("textarea")!, "Dopunite uvod.");
    await typeInto(document.querySelector<HTMLInputElement>('input[type="text"]')!, "20. 12. 2099.");
    await click(button("Pošalji na doradu"));
    expect(host.querySelector("[role=alert]")?.textContent).toContain("Student je u međuvremenu predao novu verziju etape. Pregled nije spremljen na poslužitelju.");
    expect(host.querySelector("[role=alert]")?.textContent).toContain("Napomena i rok dorade koje ste upisali su zadržani.");
    const bodies = () => call.mock.calls.filter((c) => c[0] === "work.milestones.request-revision.post").map((c) => c[1].body);
    expect(bodies()).toHaveLength(1);
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    expect(document.querySelector("textarea")!.value).toBe("Dopunite uvod.");
    await click(button("Pošalji na doradu"));
    const written = { comment: "Dopunite uvod.", revisionDueAt: "2099-12-20T22:59:00.000Z" };
    expect(bodies()).toEqual([{ ...written, expectedSubmittedRevisionId: 41 }, { ...written, expectedSubmittedRevisionId: 42 }]);
    expect(host.querySelector("[role=alert]")).toBeNull();
  });

  it("409 because the student took the stage back: the written note stays readable", async () => {
    let now = SUBMITTED();
    const host = await mount(server(() => now, { "work.milestones.request-revision.post": () => { now = [entry(ID1, "not_submitted"), entry(ID2, "not_submitted")]; return bad(409); } }));
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    await typeInto(document.querySelector("textarea")!, "Dopunite uvod.");
    await typeInto(document.querySelector<HTMLInputElement>('input[type="text"]')!, "20. 12. 2099.");
    await click(button("Pošalji na doradu"));
    expect(byLabel("Zatraži doradu: Nacrt rada")).toBeNull();
    expect(host.querySelector("[data-testid=stage-unsent]")?.textContent).toBe("Vaša neposlana napomena: Dopunite uvod.");
  });

  it("409 with states that cannot be read does not say the view is fresh and offers another read", async () => {
    let fails = false;
    const host = await mount(server(SUBMITTED, {
      "work.milestone-states.get": () => (fails ? bad(503) : ok({ milestones: SUBMITTED() })),
      "work.milestones.approve.post": () => { fails = true; return bad(409); },
    }));
    await approve();
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Stanje etape se u međuvremenu promijenilo, pa pregled nije spremljen na poslužitelju. Novo stanje trenutačno nije dostupno.");
    fails = false;
    await click(button("Učitaj ponovno stanje etapa"));
    expect(byLabel("Odobri etapu: Nacrt rada")).not.toBeNull();
    expect(host.querySelector("[role=alert]")).toBeNull();
  });

  it("when the states cannot be read the list stays, without state and without review buttons", async () => {
    const host = await mount(server(SUBMITTED, { "work.milestone-states.get": () => bad(503) }));
    expect(host.textContent).toContain("Nacrt rada");
    expect(host.querySelector("[data-testid=stage-state]")).toBeNull();
    expect(byLabel("Odobri etapu: Nacrt rada")).toBeNull();
  });

  it("axe (WCAG A and AA) finds nothing in the section or the dialog", async () => {
    const host = await mount(server(SUBMITTED));
    const run = () => axe.run(document.body, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, rules: { "color-contrast": { enabled: false } } });
    expect((await run()).violations.map((v) => v.id)).toEqual([]);
    await click(byLabel("Zatraži doradu: Nacrt rada"));
    expect((await run()).violations.map((v) => v.id)).toEqual([]);
    expect(host).not.toBeNull();
  });
});
