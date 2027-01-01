// @vitest-environment jsdom
// NZ-4 on the edit page: read, ask before saving (dz-h), a note only after the server's answer, partial failure reads again.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import { assignmentFormHr as f } from "../assignment-form/messages.hr";
import type { Call } from "../assignment-form/rules";
import SubmissionRulesLive from "./SubmissionRulesLive";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const l = f.submitRules.live;
const ok = (body: unknown) => ({ ok: true, status: 200, body });

describe("SubmissionRulesLive (NZ-4)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  async function mount(answer: (id: string, input: { body?: unknown }) => unknown) {
    const client = vi.fn(async (id: string, input: { body?: unknown }) => answer(id, input));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(SubmissionRulesLive, { assignmentId: "a1", client: client as unknown as Call }))); });
    return { host, client };
  }
  const state = (id: string, i: { body?: unknown }) => {
    if (id === "teacher.submission-withdrawal.get") return ok({ allowed: true, changedAt: null });
    if (id === "teacher.declaration-required.get") return ok({ required: true, changedAt: null });
    if (id === "teacher.submission-withdrawal.post") return ok({ allowed: (i.body as { allowed: boolean }).allowed, changedAt: null });
    return ok({ required: (i.body as { required: boolean }).required, changedAt: null });
  };
  const radio = async (name: string, value: string) => { await act(async () => { document.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!.click(); }); };
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;

  it("shows the switches as the server has them and keeps save off until something changes", async () => {
    const { host } = await mount(state);
    expect(host.querySelector<HTMLInputElement>('input[name="live-withdrawal"][value="on"]')?.checked).toBe(true);
    expect(button(l.save).disabled).toBe(true);
  });

  it("asks first, then saves only the changed switch and says so after the answer", async () => {
    const { client } = await mount(state);
    await radio("live-withdrawal", "off");
    await act(async () => { button(l.save).click(); });
    expect(document.querySelector("dialog")?.textContent).toContain(l.confirmBody);
    expect(client).not.toHaveBeenCalledWith("teacher.submission-withdrawal.post", expect.anything());
    await act(async () => { button(l.confirm).click(); });
    expect(client).toHaveBeenCalledWith("teacher.submission-withdrawal.post", expect.objectContaining({ body: { allowed: false } }));
    expect(client).not.toHaveBeenCalledWith("teacher.declaration-required.put", expect.anything());
    expect(document.querySelector('[role="status"]')?.textContent).toBe(l.saved);
  });

  it("does not say saved when the answer names another value, and reads the switches again", async () => {
    const { client } = await mount((id, i) => (id === "teacher.submission-withdrawal.post" ? ok({ allowed: true, changedAt: null }) : state(id, i)));
    await radio("live-withdrawal", "off");
    await act(async () => { button(l.save).click(); });
    await act(async () => { button(l.confirm).click(); });
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(l.unconfirmed);
    expect(document.body.textContent).not.toContain(l.saved);
    expect(client.mock.calls.filter(([id]) => id === "teacher.submission-withdrawal.get").length).toBe(2);
  });

  describe("turning the declaration off (ZEL-IZJAVA-REFLEKSIJA-WEB)", () => {
    const refused = { ok: false, status: 422, code: "invalid_input" };
    const formState = (id: string, i: { body?: unknown }) => (id === "teacher.declaration-required.put" ? refused : state(id, i));
    const checked = (name: string, value: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!.checked;
    const save = async () => {
      await act(async () => { button(l.save).click(); });
      await act(async () => { button(l.confirm).click(); });
    };
    const alert = () => document.querySelector('[role="alert"]')?.textContent;

    it("with the institution's form: says why, keeps it on and offers nothing to save", async () => {
      const { client } = await mount(formState);
      await radio("live-declaration", "off");
      await save();
      expect(client).toHaveBeenCalledWith("teacher.declaration-required.put", expect.objectContaining({ body: { required: false } }));
      expect(alert()).toBe(l.declarationMandatory);
      expect(checked("live-declaration", "on")).toBe(true);
      expect(button(l.save).disabled).toBe(true);
      expect(document.body.textContent).not.toContain(l.saved);
    });

    it("with the institution's form: tells whether the other changes were saved", async () => {
      let allowed = true;
      await mount((id, i) => {
        if (id === "teacher.submission-withdrawal.post") return ok({ allowed: (allowed = (i.body as { allowed: boolean }).allowed), changedAt: null });
        return id === "teacher.submission-withdrawal.get" ? ok({ allowed, changedAt: null }) : formState(id, i);
      });
      await radio("live-declaration", "off");
      await radio("live-withdrawal", "off");
      await save();
      expect(alert()).toBe(`${l.declarationMandatory} ${l.othersSaved}`);
      expect(checked("live-withdrawal", "off")).toBe(true);
      expect(checked("live-declaration", "on")).toBe(true);
    });

    it("with the institution's form: a refused other change is not said to be saved", async () => {
      await mount((id, i) => (id === "teacher.submission-withdrawal.post" ? { ok: false, status: 403, code: "forbidden" } : formState(id, i)));
      await radio("live-declaration", "off");
      await radio("live-withdrawal", "off");
      await save();
      expect(alert()).toBe(`${l.declarationMandatory} ${l.othersNotSaved}`);
      expect(checked("live-withdrawal", "on")).toBe(true);
    });

    it("with the institution's form: an other change without a certain answer is said to be unconfirmed", async () => {
      await mount((id, i) => (id === "teacher.submission-withdrawal.post" ? { ok: false, status: 503, code: "unavailable" } : formState(id, i)));
      await radio("live-declaration", "off");
      await radio("live-withdrawal", "off");
      await save();
      expect(alert()).toBe(`${l.declarationMandatory} ${l.unconfirmed}`);
      expect(checked("live-withdrawal", "on")).toBe(true);
    });

    it("without a form: it is saved as before", async () => {
      await mount(state);
      await radio("live-declaration", "off");
      await save();
      expect(document.querySelector('[role="status"]')?.textContent).toBe(l.saved);
      expect(checked("live-declaration", "off")).toBe(true);
    });
  });

  describe("the late rule (F4-NAS-R01, 5-M21)", () => {
    const RULE_GET = "teacher.assignment-late-rule.get";
    const RULE_PUT = "teacher.assignment-late-rule.put";
    const missing = { ok: false, status: 404, code: "not_found" };
    const TEXT = "Najviša ocjena je dobar.";
    const rule = (start: { lateSubmissionAllowed: boolean; consequence: string | null }) => (id: string, i: { body?: unknown }) => {
      if (id === RULE_GET) return ok({ ...start, setAt: "2026-10-01T08:00:00.000Z" });
      if (id === RULE_PUT) return ok({ ...(i.body as object), setAt: "2026-12-30T10:00:00.000Z" });
      return state(id, i);
    };
    const field = () => document.querySelector<HTMLTextAreaElement>("textarea");
    const type = async (text: string) => { await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field()!, text);
      field()!.dispatchEvent(new Event("input", { bubbles: true }));
    }); };
    const save = async () => {
      await act(async () => { button(l.save).click(); });
      await act(async () => { button(l.confirm).click(); });
    };
    const puts = (client: { mock: { calls: unknown[][] } }) => client.mock.calls.filter(([id]) => id === RULE_PUT).map(([, i]) => (i as { body: unknown }).body);

    it("shows the late rule as the server has it and saves a change only after the PUT echoes it", async () => {
      const { host, client } = await mount(rule({ lateSubmissionAllowed: true, consequence: null }));
      expect(host.querySelector<HTMLInputElement>('input[name="live-late"][value="yes"]')?.checked).toBe(true);
      expect(host.querySelector<HTMLInputElement>('input[name="live-late"][value="no"]')?.matches(":disabled")).toBe(false);
      expect(document.body.textContent).not.toContain(f.submitRules.lateUnavailable);
      await radio("live-late", "no");
      expect(field()).toBeNull();
      await act(async () => { button(l.save).click(); });
      expect(puts(client)).toEqual([]);
      await act(async () => { button(l.confirm).click(); });
      expect(client).toHaveBeenCalledWith(RULE_PUT, expect.objectContaining({ params: { assignmentId: "a1" }, body: { lateSubmissionAllowed: false, consequence: null } }));
      expect(client).not.toHaveBeenCalledWith("teacher.submission-withdrawal.post", expect.anything());
      expect(document.querySelector('[role="status"]')?.textContent).toBe(l.saved);
    });

    it("saves a changed consequence with the choice, and only spaces around it are no change", async () => {
      const { client } = await mount(rule({ lateSubmissionAllowed: true, consequence: TEXT }));
      expect(field()?.value).toBe(TEXT);
      expect(document.body.textContent).toContain(f.submitRules.lateConsequence);
      await type(`${TEXT}  `);
      expect(button(l.save).disabled).toBe(true);
      await type("Rad se ne pregledava prije roka za ispit.");
      await save();
      expect(puts(client)).toEqual([{ lateSubmissionAllowed: true, consequence: "Rad se ne pregledava prije roka za ispit." }]);
      expect(document.querySelector('[role="status"]')?.textContent).toBe(l.saved);
      expect(button(l.save).disabled).toBe(true);
    });

    it("keeps the written consequence while the choice goes to no and back, so nothing is left to save", async () => {
      const { client } = await mount(rule({ lateSubmissionAllowed: true, consequence: TEXT }));
      await radio("live-late", "no");
      expect(button(l.save).disabled).toBe(false);
      await radio("live-late", "yes");
      expect(field()?.value).toBe(TEXT);
      expect(button(l.save).disabled).toBe(true);
      expect(puts(client)).toEqual([]);
    });

    it("removes the consequence with an empty field", async () => {
      const { client } = await mount(rule({ lateSubmissionAllowed: true, consequence: TEXT }));
      await type("");
      await save();
      expect(puts(client)).toEqual([{ lateSubmissionAllowed: true, consequence: null }]);
    });

    it("a late PUT answer with another value is not saved, and the rules are read again", async () => {
      const { client } = await mount((id, i) => (id === RULE_PUT ? ok({ lateSubmissionAllowed: true, consequence: null, setAt: "2026-10-01T08:00:00.000Z" }) : rule({ lateSubmissionAllowed: true, consequence: null })(id, i)));
      await radio("live-late", "no");
      await save();
      expect(document.querySelector('[role="alert"]')?.textContent).toBe(l.unconfirmed);
      expect(document.body.textContent).not.toContain(l.saved);
      expect(client.mock.calls.filter(([id]) => id === RULE_GET).length).toBe(2);
    });

    it("with an older server the choice stays usable and no consequence is offered", async () => {
      const { client } = await mount((id, i) => {
        if (id === RULE_GET || id === RULE_PUT) return missing;
        if (id === "teacher.assignment-late-submission.get") return ok({ lateSubmissionAllowed: true });
        if (id === "institution.assignment-late-submission.put") return ok(i.body);
        return state(id, i);
      });
      expect(field()).toBeNull();
      await radio("live-late", "no");
      await save();
      expect(client).toHaveBeenCalledWith("institution.assignment-late-submission.put", expect.objectContaining({ params: { assignmentId: "a1" }, body: { lateSubmissionAllowed: false } }));
      expect(document.querySelector('[role="status"]')?.textContent).toBe(l.saved);
    });

    it("when the late rule cannot be read, only it stays disabled with its note", async () => {
      const { host } = await mount((id, i) => (id === RULE_GET ? { ok: false, status: 503, code: "unavailable" } : state(id, i)));
      expect(document.body.textContent).toContain(f.submitRules.lateUnavailable);
      expect(field()).toBeNull();
      expect(host.querySelector<HTMLInputElement>('input[name="live-late"][value="no"]')?.matches(":disabled")).toBe(true);
      expect(host.querySelector<HTMLInputElement>('input[name="live-withdrawal"][value="off"]')?.matches(":disabled")).toBe(false);
    });
  });

  it("says the rules cannot be read, with a retry, never an empty panel", async () => {
    await mount(() => ({ ok: false, status: 503, code: "unavailable" }));
    expect(document.body.textContent).toContain(l.unavailable);
    expect(button(l.retry)).toBeTruthy();
  });
});
