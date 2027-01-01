// @vitest-environment jsdom
// The practice publication over a stand-in client: nothing leaves before the confirmation. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { shownFixture } from "../shown-submission.fixture";
import { shownSubmissionHr as shownText } from "../shown-submission.messages.hr";
import { ExerciseRubricPublication } from "./ExerciseRubricPublication";
import { exercisePublicationHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const criteria = [{ id: "tema", title: "Tema vježbe", levels: [0, 1, 2].map((i) => ({ label: `Razina ${i + 1}`, descriptor: "" })) }];

describe("ExerciseRubricPublication", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  let show: (submission: ReturnType<typeof shownFixture>) => Promise<void>;
  const mount = async (write: (body: object) => unknown, submission = shownFixture()) => {
    const sent: object[] = [];
    const call = vi.fn(async (_id: string, input: { body?: object }) => {
      if (input.body === undefined) return { ok: true, status: 200, body: { version: 3, criteria } };
      sent.push(input.body);
      return write(input.body);
    });
    root = createRoot(document.body.appendChild(document.createElement("div")));
    const current = () => true;
    show = async (next) => {
      act(() => root!.render(h(ExerciseRubricPublication, { documentId: "d1", call: call as never, current, submission: next })));
      await settle();
    };
    await show(submission);
    return sent;
  };
  const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name)!;
  const click = async (el: HTMLElement) => { act(() => el.click()); await settle(); };
  const publish = async () => {
    await click(document.querySelector<HTMLElement>('input[type=radio][value="1"]')!);
    await click(button(t.publish));
  };

  it("an assignment that is not practice is not asked for the practice rubric; an unknown one still is", async () => {
    const asked: string[] = [];
    const assignmentId = "aaaaaaaa-0000-4000-8000-0000000000a1";
    for (const isPractice of [false, true, null]) {
      const call = vi.fn(async (id: string) => {
        asked.push(`${isPractice} ${id}`);
        if (id !== "institution.assignment.get") return { ok: true, status: 200, body: { version: 3, criteria } };
        return isPractice === null ? { ok: false, status: 503, code: "x" }
          : { ok: true, status: 200, body: { assignmentId, opensAt: "2099-01-01T00:00:00Z", dueAt: "2099-02-01T00:00:00Z", isPractice } };
      });
      root = createRoot(document.body.appendChild(document.createElement("div")));
      await act(async () => { root!.render(h(ExerciseRubricPublication, { documentId: "d1", assignmentId, call: call as never, current: () => true, submission: shownFixture() })); });
      await settle();
      act(() => root!.unmount());
      root = undefined;
    }
    expect(asked).toEqual(["false institution.assignment.get", "true institution.assignment.get", "true teacher.exercise-rubric-definition.get",
      "null institution.assignment.get", "null teacher.exercise-rubric-definition.get"]);
  });

  it("shows what the student will see and sends only after the confirmation", async () => {
    const sent = await mount((body) => ({ ok: true, status: 200, body: { ...body, publishedAt: "2026-10-28T11:00:00.000Z" } }));
    await publish();
    expect(sent).toEqual([]);
    expect(document.querySelector("dialog, [role=dialog]")?.textContent).toContain("Tema vježbe: Razina 2");
    await click(button(t.cancel));
    expect(sent).toEqual([]);
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(sent).toEqual([{ rubricVersion: 3, selectedLevels: [{ criterionId: "tema", level: 1 }], feedback: null, expectedSubmissionId: null }]);
    expect(document.body.textContent).toContain(t.published);
    expect(button(t.publish).disabled).toBe(true);
    await click(document.querySelector<HTMLElement>('input[type=radio][value="2"]')!);
    expect(button(t.publish).disabled).toBe(false);
  });

  it("the focus goes to the answer when the button cannot be used after the publication", async () => {
    await mount((body) => ({ ok: true, status: 200, body: { ...body, publishedAt: "2026-10-28T11:00:00.000Z" } }));
    await click(document.querySelector<HTMLElement>('input[type=radio][value="1"]')!);
    button(t.publish).focus();
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(document.activeElement?.textContent).toBe(t.published);
  });

  it("a server failure is not called unpublished, a refusal is", async () => {
    let status = 429;
    await mount(() => ({ ok: false, status, code: "x" }));
    await publish();
    await click(button(t.confirmSend));
    expect(document.body.textContent).toContain(t.unavailable);
    status = 503;
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(document.body.textContent).toContain(t.unconfirmed);
    expect(button(t.publish).disabled).toBe(true);
  });

  it("ARH-C1: a newer submission refuses the publication, keeps the choice and is sent only once it was shown", async () => {
    const answers = [{ ok: false, status: 409, code: "conflict" }];
    const newer = async () => ({ kind: "submission", id: "s2", revision: 2 }) as const;
    const sent = await mount((body) => answers.shift() ?? { ok: true, status: 200, body: { ...body, publishedAt: "2026-10-28T11:00:00.000Z" } }, shownFixture({ kind: "ready", id: "s1" }, newer));
    await publish();
    await click(button(t.confirmSend));
    expect(sent).toMatchObject([{ expectedSubmissionId: "s1" }]);
    await show(shownFixture({ kind: "other", id: "s2" }, newer));
    expect(document.body.textContent).toContain(shownText.new);
    expect(document.body.textContent).not.toContain(t.published);
    expect(document.querySelector<HTMLInputElement>('input[type=radio][value="1"]')!.checked).toBe(true);
    expect(button(t.publish).disabled).toBe(true);
    await show(shownFixture({ kind: "ready", id: "s2" }));
    expect(button(t.publish).disabled).toBe(true);
    await click(button(shownText.useInput));
    await click(button(t.publish));
    await click(button(t.confirmSend));
    expect(sent[1]).toMatchObject({ expectedSubmissionId: "s2", selectedLevels: [{ criterionId: "tema", level: 1 }] });
    expect(document.body.textContent).toContain(t.published);
  });

  it("ARH-C1: a submission that is not confirmed on screen sends nothing", async () => {
    const sent = await mount(() => ({ ok: false, status: 500, code: "x" }), shownFixture({ kind: "unshown" }));
    expect(document.body.textContent).toContain(shownText.unshown);
    expect(button(t.publish).disabled).toBe(true);
    expect(sent).toEqual([]);
  });
});
