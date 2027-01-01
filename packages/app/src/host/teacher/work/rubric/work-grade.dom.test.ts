// @vitest-environment jsdom
// NF-N-OCJENA-WEB: the working grade card over a stand-in client. Invented work only.
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { shownFixture } from "../shown-submission.fixture";
import { confirmedSession, FRESH_CODE_ASKED, giveUp, sendCode, stepUpDialog } from "../../../auth/step-up.fixture";
import { shownSubmissionHr as n } from "../shown-submission.messages.hr";
import type { LiveSubmission, ShownSubmission, SubmissionTarget } from "../shown-submission";
import { WorkGrade } from "./WorkGrade";
import { workGradeHr as t } from "./messages.hr";
import type { Call } from "../../../shared/work-grade/work-grade-port";

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const E = (over: object) => ({ id: "e1", grade: "3", previousGrade: null, reason: null, published: false, justificationId: null, authorId: "u1", recordedAt: "2026-12-01T10:00:00Z", ...over });
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const fail = (status: number) => ({ ok: false, status, code: "x" });
type Entry = ReturnType<typeof E>;
/** As the server answers: shown is the last published entry. */
const state = (current: Entry | null, history: Entry[] = current ? [current] : []) => ({ official: false, current, shown: history.findLast((e) => e.published) ?? null, history });

describe("WorkGrade", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; sessionStorage.clear(); });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(WorkGrade, { documentId: "d1", call, submission: shownFixture({ kind: "ready", id: "s1" }) })));
    await settle();
    return host;
  };
  const client = (table: Record<string, (input: { body?: unknown }) => unknown>) =>
    vi.fn(async (id: string, input: { body?: unknown }) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
  const click = async (el: Element) => { act(() => { (el as HTMLElement).click(); }); await settle(); };
  const radio = (host: HTMLElement, label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent === label)!.querySelector("input")!;

  it("says the grade is working in Ductura and the official entry is separate in Merlin or ISVU", async () => {
    const host = await mount(client({ "teacher.work-grade.get": () => ok(state(null)) }));
    expect(host.textContent).toContain("Radna ocjena u Ducturi nije konačna. Službeni upis obavljate zasebno u Merlinu ili ISVU-u.");
    expect(host.textContent).toContain(t.none);
    expect(host.textContent).toContain(t.historyEmpty);
  });

  it("changes state only after the server confirmed, and sends the body to the contract route", async () => {
    const saved = E({ id: "e2", grade: "4", published: true });
    const call = client({ "teacher.work-grade.get": () => ok(state(null)), "teacher.work-grade.put": () => ok(state(saved)) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["4"]!));
    await click(radio(host, t.gradeNames["4"]!).closest("div")!.parentElement!.querySelector("input[type=checkbox]")!);
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(call).toHaveBeenCalledWith("teacher.work-grade.put", { params: { documentId: "d1" }, query: undefined, body: { grade: "4", reason: null, publish: true, expectedSubmissionId: "s1", requestKey: expect.stringMatching(UUID) } });
    expect(host.textContent).toContain(t.saved);
    expect(host.textContent).toContain("objavljeno studentu");
  });

  describe("typed and not saved, OC-26", () => {
    const KEY = "ductura.work-grade-draft:d1";
    const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    const type = (host: HTMLElement, value: string) => act(() => {
      const area = host.querySelector<HTMLTextAreaElement>("textarea")!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
    /** The page is left and opened again. */
    const again = async (call: Call) => { act(() => root?.unmount()); document.body.innerHTML = ""; return mount(call); };
    const typed = async (current: Entry | null = null) => {
      const call = client({ "teacher.work-grade.get": () => ok(state(current)), "teacher.work-grade.put": () => ok(state(E({ id: "e2", grade: "4" }))) });
      const host = await mount(call);
      await click(radio(host, t.gradeNames["4"]!));
      type(host, "Jasna argumentacija");
      return { call, host };
    };

    it("comes back after a reload with a notice, without the choice to publish, and nothing is sent", async () => {
      const { call, host: first } = await typed();
      await click(first.querySelector("input[type=checkbox]")!);
      const host = await again(call);
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(true);
      expect(host.querySelector("textarea")!.value).toBe("Jasna argumentacija");
      expect(host.querySelector<HTMLInputElement>("input[type=checkbox]")!.checked).toBe(false);
      expect(host.textContent).toContain(t.restored);
      expect(call).not.toHaveBeenCalledWith("teacher.work-grade.put", expect.anything());
    });

    it("a saved grade leaves no draft", async () => {
      const { call, host } = await typed();
      await click(button(host, t.save)!);
      expect(sessionStorage.getItem(KEY)).toBeNull();
      expect((await again(call)).textContent).not.toContain(t.restored);
    });

    it("can be discarded", async () => {
      const { call } = await typed();
      const host = await again(call);
      await click(button(host, t.discard)!);
      expect(sessionStorage.getItem(KEY)).toBeNull();
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(false);
      expect(host.querySelector("textarea")!.value).toBe("");
      expect(host.textContent).not.toContain(t.restored);
    });

    it("is dropped once the recorded grade is another one", async () => {
      await typed();
      const host = await again(client({ "teacher.work-grade.get": () => ok(state(E({ grade: "2" }))) }));
      expect(radio(host, t.gradeNames["2"]!).checked).toBe(true);
      expect(host.textContent).not.toContain(t.restored);
      expect(sessionStorage.getItem(KEY)).toBeNull();
    });

    it("typed for another submission is shown, but cannot be saved before the teacher accepts it", async () => {
      const { call } = await typed();
      sessionStorage.setItem(KEY, sessionStorage.getItem(KEY)!.replace('"s1"', '"s0"'));
      const host = await again(call);
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(true);
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
      await click(button(host, t.save)!);
      expect(call.mock.calls.some(([name]) => name === "teacher.work-grade.put")).toBe(false);
    });

    it.each(["{", "null", '{"owner":null}'])("ignores a value this page did not write: %s", async (value) => {
      sessionStorage.setItem(KEY, value);
      const host = await mount(client({ "teacher.work-grade.get": () => ok(state(null)) }));
      expect(host.textContent).toContain(t.none);
      expect(host.textContent).not.toContain(t.restored);
    });

    it("of another person is dropped", async () => {
      const { call } = await typed();
      sessionStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(KEY)!), owner: "netko-drugi" }));
      expect((await again(call)).textContent).not.toContain(t.restored);
      expect(sessionStorage.getItem(KEY)).toBeNull();
    });
  });

  it("a refused save keeps the earlier state and says that nothing was saved", async () => {
    const call = client({ "teacher.work-grade.get": () => ok(state(E({}))), "teacher.work-grade.put": () => fail(429) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["3"]!));
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(host.textContent).toContain(t.failed);
    expect(host.querySelector("[role=status]")!.textContent).toContain("3 (dobar)");
  });

  it("a refused save (409) says it is not saved and what to check, without guessing one cause", async () => {
    const call = client({ "teacher.work-grade.get": () => ok(state(null)), "teacher.work-grade.put": () => fail(409) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["3"]!));
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(host.textContent).toContain("Ocjena nije spremljena na poslužitelju. Osvježite rad i provjerite je li predan");
    expect(host.textContent).not.toContain("u međuvremenu izmijenjena");
    expect(host.textContent).not.toContain(t.saved);
  });

  it("a changed grade without a reason is not sent", async () => {
    const call = client({ "teacher.work-grade.get": () => ok(state(E({}))), "teacher.work-grade.put": () => ok(state(E({}))) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["5"]!));
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.save)!);
    expect(host.textContent).toContain(t.errors.reasonNeeded);
    expect(call).not.toHaveBeenCalledWith("teacher.work-grade.put", expect.anything());
  });

  it("a changed grade is sent only after an extra confirmation that shows the old and the new grade (E30)", async () => {
    const changed = E({ id: "e2", grade: "5", previousGrade: "3", reason: "Ponovni pregled" });
    const call = client({ "teacher.work-grade.get": () => ok(state(E({}))), "teacher.work-grade.put": () => ok(state(changed, [changed, E({})])) });
    const host = await mount(call);
    await click(radio(host, t.gradeNames["5"]!));
    const reason = host.querySelector<HTMLTextAreaElement>("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reason, "Ponovni pregled");
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!;
    await click(button(t.save));
    expect(document.querySelector("[data-change]")?.textContent).toBe(`${t.changeBefore}3 (dobar) → ${t.changeAfter}5 (izvrstan)`);
    expect(call).not.toHaveBeenCalledWith("teacher.work-grade.put", expect.anything());

    await click(button(t.changeCancel));
    expect(document.body.textContent).not.toContain(t.changeTitle);
    expect(call).not.toHaveBeenCalledWith("teacher.work-grade.put", expect.anything());

    await click(button(t.save));
    await click(button(t.changeConfirm));
    expect(call).toHaveBeenCalledWith("teacher.work-grade.put", expect.objectContaining({ body: expect.objectContaining({ grade: "5", reason: "Ponovni pregled" }) }));
    expect(host.textContent).toContain(t.saved);
  });

  describe("the state line says what the student sees", () => {
    const status = async (current: Entry | null, history?: Entry[]) =>
      (await mount(client({ "teacher.work-grade.get": () => ok(state(current, history)) }))).querySelector("[role=status]")!.textContent;

    it("no grade", async () => { expect(await status(null)).toBe(t.none); });

    it("a saved grade that is not published is not called missing", async () => {
      expect(await status(E({}))).toBe("3 (dobar). Ocjena je spremljena na poslužitelju, student je još ne vidi.");
    });

    it("a published grade", async () => {
      expect(await status(E({ published: true }))).toBe("3 (dobar), objavljeno studentu");
    });

    it("a newer grade that is not published, next to the published one the student still sees", async () => {
      const first = E({ published: true });
      const next = E({ id: "e2", grade: "4", previousGrade: "3", reason: "Dorada teksta." });
      expect(await status(next, [first, next])).toBe(
        "4 (vrlo dobar), prije: 3 (dobar). Ocjena je spremljena na poslužitelju, student je još ne vidi. Student vidi ranije objavljenu ocjenu: 3 (dobar).");
    });

    it("an earlier grade the student never saw is not named as seen", async () => {
      const unseen = E({});
      const published = E({ id: "e2", grade: "4", previousGrade: "3", reason: "Dorada teksta.", published: true, points: { value: 80, max: 100 } });
      const saved = E({ id: "e3", grade: "5", previousGrade: "4", reason: "Dorada rasprave." });
      const text = await status(saved, [unseen, published, saved]);
      expect(text!.split("Student vidi")[1]).toBe(` ranije objavljenu ocjenu: 4 (vrlo dobar), ${t.points(80, 100)}.`);
    });
  });

  it("an unknown or foreign work reads as not found, a read error as unavailable with a retry", async () => {
    const gone = await mount(client({ "teacher.work-grade.get": () => fail(404) }));
    expect(gone.textContent).toContain(t.notFound);
    act(() => root?.unmount());
    const down = await mount(client({ "teacher.work-grade.get": () => fail(503) }));
    expect(down.textContent).toContain(t.unavailable);
    expect(down.textContent).toContain(t.retry);
  });

  it("the history lists earlier entries newest first with the reason, in no order of grade", async () => {
    const a = E({ id: "a", grade: "5", recordedAt: "2026-12-01T10:00:00Z" });
    const b = E({ id: "b", grade: "2", previousGrade: "5", reason: "Dorada teksta.", recordedAt: "2026-12-05T10:00:00Z" });
    const host = await mount(client({ "teacher.work-grade.get": () => ok(state(b, [a, b])) }));
    const items = [...host.querySelectorAll("ul li")].map((l) => l.textContent ?? "");
    expect(items[0]).toContain("2026-12-05");
    expect(items[0]).toContain("Razlog: Dorada teksta.");
    expect(items[1]).toContain("2026-12-01");
  });

  describe("the submission on screen (ARH-C2)", () => {
    const live = (id: string): LiveSubmission => ({ kind: "submission", id, revision: 1 });
    const other = async () => live("s2");
    const show = async (host: HTMLElement, call: Call, submission: ShownSubmission) => {
      act(() => root!.render(h(WorkGrade, { documentId: "d1", call, submission })));
      await settle();
      return host;
    };
    const open = async (call: Call, submission: ShownSubmission) => {
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      return show(host, call, submission);
    };
    const puts = (call: ReturnType<typeof vi.fn>) => call.mock.calls.filter((c) => c[0] === "teacher.work-grade.put");
    const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    const link = (host: HTMLElement) => [...host.querySelectorAll("a")].find((a) => a.textContent === n.open);
    const table = (put: () => unknown) => client({ "teacher.work-grade.get": () => ok(state(null)), "teacher.work-grade.put": put });

    it("sends the submission the teacher is looking at", async () => {
      const call = table(() => ok(state(E({ grade: "4" }))));
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await click(button(host, t.save)!);
      expect(puts(call)).toEqual([["teacher.work-grade.put", expect.objectContaining({ body: { grade: "4", reason: null, publish: false, expectedSubmissionId: "s1", requestKey: expect.stringMatching(UUID) } })]]);
      expect(host.textContent).toContain(t.saved);
    });

    it("on 409 keeps the input, names the new submission with a way to it and sends nothing again", async () => {
      const call = table(() => ({ ok: false, status: 409, code: "conflict" }));
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }, other));
      await click(radio(host, t.gradeNames["4"]!));
      await click(button(host, t.save)!);
      await show(host, call, shownFixture({ kind: "other", id: "s2" }, other));
      expect(host.textContent).toContain(n.new);
      expect(link(host)?.getAttribute("href")).toBe("/nastavnik/radovi/d1");
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(true);
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
      expect(button(host, n.useInput)).toBeUndefined();
      expect(puts(call)).toHaveLength(1);
    });

    it("says in the open confirmation why it can no longer be confirmed", async () => {
      const call = client({ "teacher.work-grade.get": () => ok(state(E({}))) });
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["5"]!));
      const reason = host.querySelector<HTMLTextAreaElement>("textarea")!;
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reason, "Ponovni pregled");
        reason.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await click(button(host, t.save)!);
      await show(host, call, shownFixture({ kind: "ready", id: "s2" }));
      const dialog = document.querySelector("[data-change]")!.parentElement!;
      expect(dialog.textContent).toContain(n.new);
      expect([...document.querySelectorAll("button")].find((b) => b.textContent === t.changeConfirm)!.disabled).toBe(true);
      expect(puts(call)).toHaveLength(0);
    });

    it("sends the kept input for the new submission only after it is on screen and the teacher says so", async () => {
      const call = table(() => ok(state(E({ grade: "4" }))));
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await show(host, call, shownFixture({ kind: "ready", id: "s2" }));
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
      await click(button(host, n.useInput)!);
      expect(puts(call)).toHaveLength(0);
      await click(button(host, t.save)!);
      expect(puts(call)).toHaveLength(1);
      expect(puts(call)[0]![1].body).toMatchObject({ grade: "4", expectedSubmissionId: "s2" });
    });

    it("a 409 with the same submission is not called a new one", async () => {
      const call = table(() => ({ ok: false, status: 409, code: "conflict" }));
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await click(button(host, t.save)!);
      expect(host.textContent).toContain(t.conflict);
      expect(host.textContent).not.toContain(n.new);
      expect(puts(call)).toHaveLength(1);
    });

    it("a draft takes no grade and says why", async () => {
      const call = table(() => ok(state(E({}))));
      const host = await open(call, shownFixture({ kind: "none" }));
      expect(host.textContent).toContain(t.draft);
      expect(radio(host, t.gradeNames["4"]!).matches(":disabled")).toBe(true);
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
      await click(button(host, t.save)!);
      expect(puts(call)).toHaveLength(0);
    });

    it("a submission withdrawn after the input is not graded and the input is not offered for the draft", async () => {
      const call = table(() => ok(state(E({}))));
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await show(host, call, shownFixture({ kind: "none" }));
      expect(host.textContent).toContain(n.withdrawn);
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(true);
      expect(button(host, n.useInput)).toBeUndefined();
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
      expect(puts(call)).toHaveLength(0);
    });

    it.each([["503", () => fail(503)], ["a lost answer", () => { throw new TypeError("network"); }]])("%s does not claim the grade was not saved", async (_, put) => {
      const call = table(put as () => unknown);
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await click(button(host, t.save)!);
      expect(host.textContent).toContain(n.unconfirmed);
      expect(host.textContent).not.toContain(t.failed);
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(true);
      expect(puts(call)).toHaveLength(1);
    });

    it("a 409 after a lost answer still does not claim that nothing was saved", async () => {
      const answers = [fail(503), { ok: false, status: 409, code: "conflict" }];
      const call = table(() => answers.shift());
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await click(button(host, t.save)!);
      await click(button(host, t.save)!);
      expect(puts(call)).toHaveLength(2);
      expect(host.textContent).toContain(n.unconfirmed);
      expect(host.textContent).not.toContain(t.conflict);
      await show(host, call, shownFixture({ kind: "other", id: "s2" }, other));
      expect(host.textContent).toContain(n.unsure.new);
      expect(host.textContent).not.toContain(n.new);
    });

    it("the focus stays in the card after the input is kept for the work on screen", async () => {
      const call = table(() => ok(state(E({ grade: "4" }))));
      const host = await open(call, shownFixture({ kind: "ready", id: "s1" }));
      await click(radio(host, t.gradeNames["4"]!));
      await show(host, call, shownFixture({ kind: "ready", id: "s2" }));
      button(host, n.useInput)!.focus();
      await click(button(host, n.useInput)!);
      expect(document.activeElement?.textContent).toBe(n.kept);
      await click(button(host, t.save)!);
      expect(host.textContent).not.toContain(n.kept);
    });

    it("a submission that cannot be named on screen can be checked again", async () => {
      const recheck = vi.fn(async () => live("s1"));
      const host = await open(table(() => ok(state(null))), shownFixture({ kind: "unshown" }, recheck));
      await click(button(host, n.retry)!);
      expect(recheck).toHaveBeenCalledTimes(1);
    });

    /** A card over a live submission that changes on "Provjeri ponovno", as on the page. */
    const openLive = async (call: Call, first: SubmissionTarget, answers: SubmissionTarget[]) => {
      const recheck = vi.fn();
      const Live = () => {
        const [target, setTarget] = useState(first);
        const ask = async (): Promise<LiveSubmission> => {
          recheck();
          const next = answers.shift() ?? target;
          await Promise.resolve();
          setTarget(next);
          return "id" in next ? live(next.id) : { kind: next.kind === "none" ? "none" : "unknown" };
        };
        return h(WorkGrade, { documentId: "d1", call, submission: { ...shownFixture(target), recheck: ask } });
      };
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      act(() => root!.render(h(Live)));
      await settle();
      return { host, recheck };
    };
    const press = async (host: HTMLElement, label: string) => { button(host, label)!.focus(); await click(button(host, label)!); };

    it("a work submitted meanwhile takes a grade after it is checked again, without a reload", async () => {
      const call = table(() => ok(state(E({ grade: "4" }))));
      const { host, recheck } = await openLive(call, { kind: "none" }, [{ kind: "none" }, { kind: "ready", id: "s1" }]);
      await press(host, n.retry);
      expect(host.textContent).toContain(t.draft);
      expect(document.activeElement).toBe(button(host, n.retry));
      await press(host, n.retry);
      expect(recheck).toHaveBeenCalledTimes(2);
      expect(host.textContent).not.toContain(t.draft);
      expect(document.activeElement?.textContent).toBe(n.checked);
      await click(radio(host, t.gradeNames["4"]!));
      expect(host.textContent).not.toContain(n.checked);
      await click(button(host, t.save)!);
      expect(puts(call)).toHaveLength(1);
      expect(puts(call)[0]![1].body).toMatchObject({ grade: "4", expectedSubmissionId: "s1" });
    });

    it("a draft whose check fails or whose submission is not on screen stays closed, with the focus on the reason", async () => {
      const { host } = await openLive(table(() => ok(state(null))), { kind: "none" }, [{ kind: "unknown" }, { kind: "unshown" }]);
      await press(host, n.retry);
      expect(document.activeElement?.textContent).toContain(n.unknown);
      await press(host, n.retry);
      expect(document.activeElement?.textContent).toContain(n.unshown);
      expect(link(host)).toBeDefined();
      expect(radio(host, t.gradeNames["4"]!).matches(":disabled")).toBe(true);
    });

    it("a withdrawn submission can be checked again; the input stays and nothing is sent by itself", async () => {
      const call = table(() => ({ ok: false, status: 409, code: "conflict" }));
      const { host, recheck } = await openLive(call, { kind: "ready", id: "s1" }, [{ kind: "none" }, { kind: "ready", id: "s2" }]);
      await click(radio(host, t.gradeNames["4"]!));
      await click(button(host, t.save)!);
      expect(host.textContent).toContain(n.withdrawn);
      await press(host, n.retry);
      expect(recheck).toHaveBeenCalledTimes(2);
      expect(document.activeElement?.textContent).toContain(n.new);
      expect(radio(host, t.gradeNames["4"]!).checked).toBe(true);
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
      expect(button(host, n.useInput)).toBeDefined();
      expect(puts(call)).toHaveLength(1);
    });

    it.each([["checking", n.checking], ["unknown", n.unknown], ["unshown", n.unshown]] as const)("takes no input while the submission is %s", async (kind, text) => {
      const host = await open(table(() => ok(state(null))), shownFixture({ kind }));
      expect(host.textContent).toContain(text);
      expect(radio(host, t.gradeNames["4"]!).matches(":disabled")).toBe(true);
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
    });

    it("an older submission on screen takes no grade and links to the last one", async () => {
      const host = await open(table(() => ok(state(null))), shownFixture({ kind: "other", id: "s2" }));
      expect(host.textContent).toContain(n.other);
      expect(link(host)).toBeDefined();
      expect(button(host, t.save)!.getAttribute("aria-disabled")).toBe("true");
    });
  });

  it("a change that needs a fresh code goes on after it, and giving up keeps what was entered (IDN-6)", async () => {
    // The server takes the code.
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
    const before = E({ published: true });
    const changed = E({ id: "e2", grade: "5", previousGrade: "3", reason: "Ponovni pregled", published: true });
    const puts: unknown[] = [FRESH_CODE_ASKED, FRESH_CODE_ASKED, ok(state(changed, [changed, before]))];
    const call = client({ "teacher.work-grade.get": () => ok(state(before)), "teacher.work-grade.put": () => puts.shift() });
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(WorkGrade, { documentId: "d1", call, submission: shownFixture({ kind: "ready", id: "s1" }), secondFactor: confirmedSession })));
    await settle();
    await click(radio(host, t.gradeNames["5"]!));
    const reason = host.querySelector<HTMLTextAreaElement>("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(reason, "Ponovni pregled");
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!;
    const sent = () => call.mock.calls.filter(([id]) => id === "teacher.work-grade.put").map(([, input]) => (input as { body: object }).body);
    await click(button(t.save));
    await click(button(t.changeConfirm));
    expect(stepUpDialog()).toBeDefined();
    await giveUp();
    expect(sent()).toHaveLength(1);
    expect(host.textContent).toContain(t.stepUp.stepUpCancelled);
    expect(host.textContent).not.toContain(t.saved);
    expect(reason.value).toBe("Ponovni pregled");
    expect(radio(host, t.gradeNames["5"]!).checked).toBe(true);

    await click(button(t.save));
    await click(button(t.changeConfirm));
    const code = stepUpDialog()!.querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(code, "123456");
      code.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await sendCode();
    expect(sent()).toHaveLength(3);
    expect(sent()[2]).toMatchObject({ grade: "5", reason: "Ponovni pregled", expectedSubmissionId: "s1" });
    expect(host.textContent).toContain(t.saved);
    vi.unstubAllGlobals();
  });
});
