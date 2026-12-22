// @vitest-environment jsdom
// NF-A-MENTOR-ZAMJENA-WEB: the states of "Zamjena mentora" (loading, empty, error, refused) for the mentor, the substitute
// and the student, and axe on each. Every id, name and date is invented.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { substitutionText as t } from "./messages.hr";
import { StudentSubstitutes } from "./StudentSubstitutes";
import { SubstitutionCard } from "./SubstitutionCard";
import type { SubstitutionCall } from "./substitution";
import { stubCall, type LooseReply } from "../../shared/api-call-stub";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const MENTORSHIP = "00000000-0000-4000-8000-0000000b7b01";
const SUBSTITUTE = "00000000-0000-4000-8000-0000000b7a01";
const MENTORSHIPS = [{ mentorshipId: MENTORSHIP, name: "Ivana Ogledna" }];
const row = (n: number, over: Record<string, unknown> = {}) => ({
  substitutionId: `00000000-0000-4000-8000-0000000b7c0${n}`, part: "mentor", mentorshipId: MENTORSHIP, assignmentId: null, studentId: null,
  workType: "bachelor_thesis", mentorId: "00000000-0000-4000-8000-0000000b7d01", mentorName: { givenName: "Marija", familyName: "Mentorić" },
  substituteId: SUBSTITUTE, substituteName: { givenName: "Petar", familyName: "Primjerni" },
  startsAt: "2027-01-31T23:00:00.000Z", endsAt: "2027-02-28T23:00:00.000Z", status: "pending",
  proposedAt: "2027-01-10T10:00:00.000Z", decidedAt: null, endedAt: null, ...over,
});

type Answer = LooseReply;
type Seen = { id: string; params: unknown; body: unknown };
function server(list: Answer | (() => Answer), writes: Answer[] = []) {
  const seen: Seen[] = [];
  const call = stubCall<SubstitutionCall>(async (id, input) => {
    seen.push({ id, params: input.params, body: input.body });
    if (id === "mentorship.substitutions.get") return typeof list === "function" ? list() : list;
    return writes.shift()!;
  });
  return { call: () => call, writes: () => seen.filter((s) => s.id !== "mentorship.substitutions.get"), reads: () => seen.filter((s) => s.id === "mentorship.substitutions.get").length };
}
const listOf = (...rows: unknown[]): Answer => ({ ok: true, status: 200, body: { substitutions: rows } });

let root: Root | null = null;
const settle = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function mount(element: ReturnType<typeof h>) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(element); });
  return host;
}
const card = (call: () => SubstitutionCall, extra: { mentorships?: typeof MENTORSHIPS; onSignedOut?: () => void } = {}) =>
  h(SubstitutionCard, { call, mentorships: extra.mentorships ?? MENTORSHIPS, onSignedOut: extra.onSignedOut });
const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
const setValue = async (input: HTMLInputElement | HTMLSelectElement, value: string) => {
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
};
const fieldOf = (host: HTMLElement, label: string) => {
  const l = [...host.querySelectorAll("label")].find((x) => x.textContent?.startsWith(label));
  return host.querySelector(`#${CSS.escape(l!.getAttribute("for")!)}`) as HTMLInputElement | HTMLSelectElement;
};
async function fill(host: HTMLElement, substitute = SUBSTITUTE) {
  await setValue(fieldOf(host, t.propose.mentorship), MENTORSHIP);
  await setValue(fieldOf(host, t.propose.substitute), substitute);
  await setValue(fieldOf(host, t.propose.from), "2027-02-01");
  await setValue(fieldOf(host, t.propose.to), "2027-02-28");
}
async function noAxeViolations(host: HTMLElement) {
  const result = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
}

afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("the mentor's card", () => {
  it("says loading while the read is open, not that there is nothing", async () => {
    const host = await mount(card(() => (() => new Promise(() => undefined)) as SubstitutionCall));
    expect(host.textContent).toContain(t.loading);
    expect(host.textContent).not.toContain(t.mine.empty);
  });

  it("empty: says no proposal yet and still offers the form", async () => {
    const s = server(listOf());
    const host = await mount(card(s.call));
    await settle();
    expect(host.textContent).toContain(t.mine.empty);
    expect(host.querySelector("[data-testid=substitution-form]")).not.toBeNull();
    await noAxeViolations(host);
  });

  it("error: says unavailable, never 'empty', and asks again on retry", async () => {
    let fail = true;
    const s = server(() => (fail ? { ok: false, status: 503, code: "unavailable" } : listOf(row(1))));
    const host = await mount(card(s.call));
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.unavailable);
    expect(host.textContent).not.toContain(t.mine.empty);
    await noAxeViolations(host);
    fail = false;
    await act(async () => { button(host, t.retry).click(); });
    await settle();
    expect(host.querySelectorAll("[data-testid=substitution-mine]")).toHaveLength(1);
    expect(host.querySelector("[role=alert]")).toBeNull();
  });

  it("lists each proposal with its state and period, and the substituted works with their period", async () => {
    const s = server(listOf(row(1), row(2, { part: "substitute", status: "active", assignmentId: MENTORSHIP })));
    const host = await mount(card(s.call));
    await settle();
    const mine = host.querySelector("[data-testid=substitution-mine]")!.textContent!;
    expect(mine).toContain("Ivana Ogledna: zamjenik Petar Primjerni");
    expect(mine).toContain(t.states.pending);
    expect(mine).toContain("1. 2. 2027. – 28. 2. 2027.");
    const held = host.querySelector("[data-testid=substitution-held]")!.textContent!;
    expect(held).toContain("Završni rad, umjesto: Marija Mentorić");
    expect(held).toContain(t.substitute.period("1. 2. 2027. – 28. 2. 2027."));
    expect(held).toContain(t.states.active);
    await noAxeViolations(host);
  });

  it("proposes a substitute: the body is the period as the server takes it, and the list is read again", async () => {
    const s = server(listOf(), [{ ok: true, status: 201, body: { substitutionId: row(1).substitutionId, status: "pending" } }]);
    const host = await mount(card(s.call));
    await settle();
    await fill(host);
    await act(async () => { button(host, t.propose.button).click(); });
    await settle();
    expect(s.writes()).toEqual([{
      id: "mentorship.substitution.post", params: { mentorshipId: MENTORSHIP },
      body: { substituteId: SUBSTITUTE, startsAt: "2027-01-31T23:00:00.000Z", endsAt: "2027-02-28T23:00:00.000Z" },
    }]);
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.propose.proposed);
    expect(s.reads()).toBe(2);
    expect(fieldOf(host, t.propose.substitute).value).toBe("");
  });

  it("refused (409 overlap): says so, keeps the draft and sends nothing twice", async () => {
    const s = server(listOf(), [{ ok: false, status: 409, code: "conflict" }]);
    const host = await mount(card(s.call));
    await settle();
    await fill(host);
    await act(async () => { button(host, t.propose.button).click(); });
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.propose.overlap);
    expect(fieldOf(host, t.propose.substitute).value).toBe(SUBSTITUTE);
    expect(s.writes()).toHaveLength(1);
    await noAxeViolations(host);
  });

  it("a bad draft is said on the field and nothing is sent", async () => {
    const s = server(listOf());
    const host = await mount(card(s.call));
    await settle();
    await act(async () => { button(host, t.propose.button).click(); });
    expect(host.textContent).toContain(t.propose.mentorshipRequired);
    expect(host.textContent).toContain(t.propose.substituteInvalid);
    await fill(host, "nije-sifra");
    await setValue(fieldOf(host, t.propose.to), "2027-01-15");
    await act(async () => { button(host, t.propose.button).click(); });
    expect(host.textContent).toContain(t.propose.substituteInvalid);
    expect(s.writes()).toEqual([]);
    await noAxeViolations(host);
  });

  it("an outcome that is not known is not said to be sent", async () => {
    const s = server(listOf(), [{ ok: false, status: 500, code: "boom" }]);
    const host = await mount(card(s.call));
    await settle();
    await fill(host);
    await act(async () => { button(host, t.propose.button).click(); });
    await settle();
    expect(host.textContent).toContain(t.propose.unknown);
    expect(host.textContent).not.toContain(t.propose.proposed);
  });

  it("ends a proposal that is not over, and offers it for no other", async () => {
    const s = server(listOf(row(1, { status: "active" }), row(2, { status: "declined" })), [{ ok: true, status: 200, body: { substitutionId: row(1).substitutionId, status: "ended" } }]);
    const host = await mount(card(s.call));
    await settle();
    const ends = [...host.querySelectorAll("button")].filter((b) => b.textContent === t.mine.end);
    expect(ends).toHaveLength(1);
    expect(ends[0]!.getAttribute("aria-label")).toBe(t.mine.endFor("Ivana Ogledna"));
    await act(async () => { ends[0]!.click(); });
    await settle();
    expect(s.writes()).toEqual([]);
    const dialog = host.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain(t.mine.endAgain);
    await act(async () => { [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.mine.end)!.click(); });
    await settle();
    expect(s.writes()).toEqual([{ id: "mentorship.substitution-end.post", params: { substitutionId: row(1).substitutionId }, body: undefined }]);
    expect(dialog.open).toBe(false);
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.mine.ended);
  });

  it("the focus goes to the answer when the ended row loses its button", async () => {
    let status = "active";
    const s = server(() => listOf(row(1, { status })), [{ ok: true, status: 200, body: { substitutionId: row(1).substitutionId, status: "ended" } }]);
    const host = await mount(card(s.call));
    await settle();
    button(host, t.mine.end).focus();
    await act(async () => { button(host, t.mine.end).click(); });
    status = "ended";
    await act(async () => { [...host.querySelectorAll("dialog button")].find((b) => b.textContent === t.mine.end)!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await settle();
    expect(document.activeElement?.textContent).toBe(t.mine.ended);
  });

  it("a confirmed substitution stays when the mentor gives up in the dialog", async () => {
    const s = server(listOf(row(1, { status: "scheduled" })));
    const host = await mount(card(s.call));
    await settle();
    await act(async () => { button(host, t.mine.end).click(); });
    const dialog = host.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    await act(async () => { [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.mine.endCancel)!.click(); });
    await settle();
    expect(dialog.open).toBe(false);
    expect(s.writes()).toEqual([]);
  });

  it("a proposal nobody has confirmed is taken back without a dialog", async () => {
    const s = server(listOf(row(1, { status: "pending" })), [{ ok: true, status: 200, body: { substitutionId: row(1).substitutionId, status: "ended" } }]);
    const host = await mount(card(s.call));
    await settle();
    await act(async () => { button(host, t.mine.end).click(); });
    await settle();
    expect(s.writes()).toHaveLength(1);
  });

  it("a signed-out answer hands over to the page's sign-in", async () => {
    let out = 0;
    const s = server({ ok: false, status: 401, code: "unauthorized" });
    await mount(card(s.call, { onSignedOut: () => { out++; } }));
    await settle();
    expect(out).toBe(1);
  });

  it("without a mentorship the form is not offered", async () => {
    const host = await mount(card(server(listOf()).call, { mentorships: [] }));
    await settle();
    expect(host.textContent).toContain(t.propose.noMentorships);
    expect(host.querySelector("[data-testid=substitution-form]")).toBeNull();
  });
});

describe("the student's card", () => {
  const student = (call: () => SubstitutionCall) => h(StudentSubstitutes, { call });
  it("loading, empty and error are three different things", async () => {
    let host = await mount(student(() => (() => new Promise(() => undefined)) as SubstitutionCall));
    expect(host.textContent).toContain(t.loading);
    act(() => root?.unmount());
    host = await mount(student(server(listOf()).call));
    await settle();
    expect(host.textContent).toContain(t.student.empty);
    expect(host.querySelector("[role=alert]")).toBeNull();
    await noAxeViolations(host);
    act(() => root?.unmount());
    host = await mount(student(server({ ok: false, status: 500, code: "x" }).call));
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.unavailable);
    expect(host.textContent).not.toContain(t.student.empty);
  });

  it("names the substitute, the mentor and the period; a declined one is not shown", async () => {
    const s = server(listOf(row(1, { part: "student", status: "scheduled" }), row(2, { part: "student", status: "declined" })));
    const host = await mount(student(s.call));
    await settle();
    const rows = [...host.querySelectorAll("[data-testid=substitution-student]")];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.textContent).toContain("Petar Primjerni mijenja mentora Marija Mentorić");
    expect(rows[0]!.textContent).toContain(t.student.period("1. 2. 2027. – 28. 2. 2027."));
    expect(rows[0]!.textContent).toContain(t.states.scheduled);
    await noAxeViolations(host);
  });
});
