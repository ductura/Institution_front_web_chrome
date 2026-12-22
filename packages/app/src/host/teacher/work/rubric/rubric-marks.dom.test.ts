// @vitest-environment jsdom
// WEB-V17-RUBRIC-MARK: the marks card over a stand-in client. Invented work and rubric only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { shownFixture } from "../shown-submission.fixture";
import { shownSubmissionHr as n } from "../shown-submission.messages.hr";
import type { ShownSubmission } from "../shown-submission";
import { RubricMarks } from "./RubricMarks";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LEVELS = [0, 1, 2].map((i) => ({ label: `Razina ${i + 1}`, descriptor: "" }));
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const client = (over: Record<string, (input: { body?: unknown }) => unknown> = {}) => {
  const table: Record<string, (input: { body?: unknown }) => unknown> = {
    "teacher.work.get": () => ok({ documentId: "d1", assignmentId: "a1" }),
    "teacher.assignment-rubric.get": () => ok({ version: 1, criteria: [{ id: "k1", title: "Struktura", levels: LEVELS }] }),
    "teacher.work-rubric.get": () => ok({ rubricVersion: 1, marks: [{ criterionId: "k1", level: null, note: null }] }),
    "teacher.work-rubric-mark-for-draft.put": ({ body }) => ok({ criterionId: "k1", ...(body as object) }),
    // NF-N-PRIGOVOR-WEB: the card also lists the student's objections to the work; here there are none.
    "teacher.assessment-objections.get": () => ok({ objections: [] }),
    ...over,
  };
  return vi.fn(async (id: string, input: { body?: unknown }) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
};

describe("RubricMarks", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(RubricMarks, { documentId: "d1", call, submission: shownFixture() })));
    await settle();
    return host;
  };

  it("a mark of a criterion that no longer exists shows the sentence, never the identifier", async () => {
    const call = client({ "teacher.work-rubric.get": () => ok({ rubricVersion: 1, marks: [{ criterionId: "k-obrisan-77", level: null, note: null }] }) });
    const host = await mount(call);
    expect(host.textContent).toContain("Kriterij više ne postoji.");
    expect(host.textContent).not.toContain("k-obrisan-77");
  });

  it("an unavailable read is one alert frame with a retry that reads again", async () => {
    let calls = 0;
    const call = client({ "teacher.work-rubric.get": () => (calls++ === 0 ? { ok: false, status: 503, code: "unavailable" } : ok({ rubricVersion: 1, marks: [] })) });
    const host = await mount(call);
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Kriteriji trenutačno nisu dostupni.");
    await act(async () => { [...host.querySelectorAll("button")].find((x) => x.textContent === "Pokušaj ponovno")!.click(); });
    await settle();
    expect(host.querySelector("[role=alert]")).toBeNull();
  });

  it("marks a level and saves it; the save button waits for a change", async () => {
    const call = client();
    const host = await mount(call);
    const save = [...host.querySelectorAll("button")].find((b) => b.textContent === "Spremi")!;
    expect(save.disabled).toBe(true);
    const radio = host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!;
    await act(async () => { radio.click(); });
    expect(save.disabled).toBe(false);
    await act(async () => { save.click(); });
    await settle();
    const put = call.mock.calls.find((c) => c[0] === "teacher.work-rubric-mark-for-draft.put")!;
    expect(put[1]).toMatchObject({ params: { documentId: "d1", criterionId: "k1" }, body: { level: 1, note: null } });
    expect(host.textContent).toContain("Spremljeno na poslužitelju.");
    expect(host.textContent).not.toMatch(/\d+\s*\/\s*\d+|zbroj ukupno/i);
  });

  it.each(["saved", "refused"])("closes the level and the note while the save is on its way, and opens them when it is %s", async (outcome) => {
    let answer: (value: unknown) => void = () => undefined;
    const call = client({ "teacher.work-rubric-mark-for-draft.put": () => new Promise((resolve) => { answer = resolve; }) });
    const host = await mount(call);
    const note = host.querySelector("textarea")!;
    const radio = host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!;
    await act(async () => { radio.click(); });
    expect(note.disabled).toBe(false);
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "Spremi")!.click(); });
    await settle();
    expect(note.matches(":disabled")).toBe(true);
    expect(radio.matches(":disabled")).toBe(true);
    await act(async () => { answer(outcome === "saved" ? ok({ criterionId: "k1", level: 1, note: null }) : { ok: false, status: 409, code: "conflict" }); });
    await settle();
    expect(note.matches(":disabled")).toBe(false);
    expect(radio.checked).toBe(true);
  });

  it("without a rubric shows no criteria but still offers the text for the student", async () => {
    const host = await mount(client({ "teacher.assignment-rubric.get": () => ok({ version: 0, criteria: [] }) }));
    expect(host.querySelector("ul")).toBeNull();
    expect(host.querySelector("textarea")).not.toBeNull();
  });

  it("shows an error, not an empty card, when the read fails, and can retry", async () => {
    let fail = true;
    const host = await mount(client({ "teacher.assignment-rubric.get": () => (fail ? { ok: false, status: 500 } : ok({ version: 1, criteria: [{ id: "k1", title: "Struktura", levels: LEVELS }] })) }));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("nisu dostupni");
    fail = false;
    await act(async () => { host.querySelector("button")!.click(); });
    await settle();
    expect(host.textContent).toContain("Struktura");
  });

  it("keeps the old mark and says so when saving is refused", async () => {
    const host = await mount(client({ "teacher.work-rubric-mark-for-draft.put": () => ({ ok: false, status: 429 }) }));
    await act(async () => { host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[2]!.click(); });
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "Spremi")!.click(); });
    await settle();
    expect(host.textContent).toContain("Oznaka nije spremljena");
    expect(host.textContent).not.toContain("Spremljeno na poslužitelju.");
  });

  it("handles a criterion whose id is an Object.prototype name", async () => {
    const call = client({
      "teacher.assignment-rubric.get": () => ok({ version: 1, criteria: [{ id: "constructor", title: "Ogledni", levels: LEVELS }] }),
      "teacher.work-rubric.get": () => ok({ rubricVersion: 1, marks: [{ criterionId: "constructor", level: 2, note: "too-long" }] }),
      "teacher.work-rubric-mark-for-draft.put": ({ body }) => ok({ criterionId: "constructor", ...(body as object) }),
    });
    const host = await mount(call);
    const radios = host.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[2]!.checked).toBe(true);
    expect(host.querySelector("textarea")!.value).toBe("too-long");
    await act(async () => { radios[0]!.click(); });
    await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === "Spremi")!.click(); });
    await settle();
    expect(call.mock.calls.find((c) => c[0] === "teacher.work-rubric-mark-for-draft.put")![1]).toMatchObject({ body: { level: 0, note: "too-long" } });
  });

  describe("the submission on screen (ARH-C2)", () => {
    const FOR = "teacher.work-rubric-mark-for-submission.put";
    const other = async () => ({ kind: "submission" as const, id: "s2", revision: 2 });
    const show = async (host: HTMLElement, call: Call, submission: ShownSubmission) => {
      act(() => root!.render(h(RubricMarks, { documentId: "d1", call, submission })));
      await settle();
    };
    const open = async (call: Call, submission: ShownSubmission) => {
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await show(host, call, submission);
      return host;
    };
    const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    const press = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };
    const level = (host: HTMLElement) => host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!;
    const puts = (call: ReturnType<typeof vi.fn>) => call.mock.calls.filter((c) => String(c[0]).startsWith("teacher.work-rubric-mark"));

    it("marks the submission the teacher is looking at", async () => {
      const call = client({ [FOR]: () => ok({ criterionId: "k1", level: 1, note: null }) });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await press(level(host));
      await press(button(host, "Spremi")!);
      expect(puts(call)).toEqual([[FOR, expect.objectContaining({ params: { documentId: "d1", criterionId: "k1" }, body: { level: 1, note: null, expectedSubmissionId: "s1" } })]]);
      expect(host.textContent).toContain("Spremljeno na poslužitelju.");
    });

    it("on 409 keeps the level, links to the new submission and moves to it only on the teacher's word", async () => {
      let refuse = true;
      const call = client({ [FOR]: () => refuse ? { ok: false, status: 409, code: "conflict" } : ok({ criterionId: "k1", level: 1, note: null }) });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }, other));
      await press(level(host));
      await press(button(host, "Spremi")!);
      await show(host, call, shownFixture({ kind: "other", id: "s2" }, other));
      expect(host.textContent).toContain(n.new);
      expect([...host.querySelectorAll("a")].some((a) => a.textContent === n.open && a.getAttribute("href") === "/nastavnik/radovi/d1")).toBe(true);
      expect(level(host).checked).toBe(true);
      expect(button(host, "Spremi")!.disabled).toBe(true);
      expect(puts(call)).toHaveLength(1);
      refuse = false;
      await show(host, call, shownFixture({ kind: "ready", id: "s2" }, other));
      expect(puts(call)).toHaveLength(1);
      await press(button(host, n.useInput)!);
      await press(button(host, "Spremi")!);
      expect(puts(call)).toHaveLength(2);
      expect(puts(call)[1]![1].body).toMatchObject({ level: 1, expectedSubmissionId: "s2" });
    });

    it.each([500, 503, 0])("after an answer of %i does not say whether the level was saved, not even after a later 409", async (status) => {
      let first = true;
      const call = client({ [FOR]: () => { const s = first ? status : 409; first = false; return { ok: false, status: s, code: s === 409 ? "conflict" : "x" }; } });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }, other));
      await press(level(host));
      await press(button(host, "Spremi")!);
      expect(host.textContent).toContain(n.unconfirmed);
      expect(host.textContent).not.toContain("Oznaka nije spremljena");
      await press(button(host, "Spremi")!);
      await show(host, call, shownFixture({ kind: "other", id: "s2" }, other));
      expect(host.textContent).toContain(n.unsure.new);
      expect(host.textContent).not.toContain("Ništa nije spremljeno");
      expect(level(host).checked).toBe(true);
      expect(puts(call)).toHaveLength(2);
    });

    it("a work submitted while its draft was marked is not marked", async () => {
      const call = client();
      const host = await open(call, shownFixture({ kind: "none" }, other));
      await press(level(host));
      await press(button(host, "Spremi")!);
      expect(puts(call)).toHaveLength(0);
      expect(level(host).checked).toBe(true);
    });

    it("a withdrawn submission can be checked again from the mark; the level stays and is not sent", async () => {
      const call = client();
      const recheck = vi.fn(other);
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await press(level(host));
      await show(host, call, shownFixture({ kind: "none" }, recheck));
      expect(host.textContent).toContain(n.withdrawn);
      await press(button(host, n.retry)!);
      expect(recheck).toHaveBeenCalledTimes(1);
      expect(level(host).checked).toBe(true);
      expect(puts(call)).toHaveLength(0);
    });

    it("takes no level while the submission on screen is not confirmed", async () => {
      const host = await open(client(), shownFixture({ kind: "unknown" }));
      expect(host.textContent).toContain(n.unknown);
      expect(level(host).matches(":disabled")).toBe(true);
    });
  });

  describe("the submission on screen (ARH-C2)", () => {
    const FOR = "teacher.work-rubric-mark-for-submission.put";
    const other = async () => ({ kind: "submission" as const, id: "s2", revision: 2 });
    const show = async (host: HTMLElement, call: Call, submission: ShownSubmission) => {
      act(() => root!.render(h(RubricMarks, { documentId: "d1", call, submission })));
      await settle();
    };
    const open = async (call: Call, submission: ShownSubmission) => {
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await show(host, call, submission);
      return host;
    };
    const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    const press = async (el: HTMLElement) => { await act(async () => { el.click(); }); await settle(); };
    const level = (host: HTMLElement) => host.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!;
    const puts = (call: ReturnType<typeof vi.fn>) => call.mock.calls.filter((c) => String(c[0]).startsWith("teacher.work-rubric-mark"));

    it("marks the submission the teacher is looking at", async () => {
      const call = client({ [FOR]: () => ok({ criterionId: "k1", level: 1, note: null }) });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await press(level(host));
      await press(button(host, "Spremi")!);
      expect(puts(call)).toEqual([[FOR, expect.objectContaining({ params: { documentId: "d1", criterionId: "k1" }, body: { level: 1, note: null, expectedSubmissionId: "s1" } })]]);
      expect(host.textContent).toContain("Spremljeno na poslužitelju.");
    });

    it("on 409 keeps the level, links to the new submission and moves to it only on the teacher's word", async () => {
      let refuse = true;
      const call = client({ [FOR]: () => refuse ? { ok: false, status: 409, code: "conflict" } : ok({ criterionId: "k1", level: 1, note: null }) });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }, other));
      await press(level(host));
      await press(button(host, "Spremi")!);
      await show(host, call, shownFixture({ kind: "other", id: "s2" }, other));
      expect(host.textContent).toContain(n.new);
      expect([...host.querySelectorAll("a")].some((a) => a.textContent === n.open && a.getAttribute("href") === "/nastavnik/radovi/d1")).toBe(true);
      expect(level(host).checked).toBe(true);
      expect(button(host, "Spremi")!.disabled).toBe(true);
      expect(puts(call)).toHaveLength(1);
      refuse = false;
      await show(host, call, shownFixture({ kind: "ready", id: "s2" }, other));
      expect(puts(call)).toHaveLength(1);
      await press(button(host, n.useInput)!);
      await press(button(host, "Spremi")!);
      expect(puts(call)).toHaveLength(2);
      expect(puts(call)[1]![1].body).toMatchObject({ level: 1, expectedSubmissionId: "s2" });
    });

    it.each([500, 503, 0])("after an answer of %i does not say whether the level was saved, not even after a later 409", async (status) => {
      let first = true;
      const call = client({ [FOR]: () => { const s = first ? status : 409; first = false; return { ok: false, status: s, code: s === 409 ? "conflict" : "x" }; } });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }, other));
      await press(level(host));
      await press(button(host, "Spremi")!);
      expect(host.textContent).toContain(n.unconfirmed);
      expect(host.textContent).not.toContain("Oznaka nije spremljena");
      await press(button(host, "Spremi")!);
      await show(host, call, shownFixture({ kind: "other", id: "s2" }, other));
      expect(host.textContent).toContain(n.unsure.new);
      expect(host.textContent).not.toContain("Ništa nije spremljeno");
      expect(level(host).checked).toBe(true);
      expect(puts(call)).toHaveLength(2);
    });

    it("a work submitted while its draft was marked is not marked", async () => {
      const call = client();
      const host = await open(call, shownFixture({ kind: "none" }, other));
      await press(level(host));
      await press(button(host, "Spremi")!);
      expect(puts(call)).toHaveLength(0);
      expect(level(host).checked).toBe(true);
    });

    it("a withdrawn submission can be checked again from the mark; the level stays and is not sent", async () => {
      const call = client();
      const recheck = vi.fn(other);
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await press(level(host));
      await show(host, call, shownFixture({ kind: "none" }, recheck));
      expect(host.textContent).toContain(n.withdrawn);
      await press(button(host, n.retry)!);
      expect(recheck).toHaveBeenCalledTimes(1);
      expect(level(host).checked).toBe(true);
      expect(puts(call)).toHaveLength(0);
    });

    it("takes no level while the submission on screen is not confirmed", async () => {
      const host = await open(client(), shownFixture({ kind: "unknown" }));
      expect(host.textContent).toContain(n.unknown);
      expect(level(host).matches(":disabled")).toBe(true);
    });
  });
});
