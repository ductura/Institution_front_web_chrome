// @vitest-environment jsdom
// WEB-PREDAJE-IMENA: the page of the submissions of one assignment shows the student's name from
// teacher.assignment-overview.get, not the student's id. Invented data only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

const STUDENT_A = "5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d01";
const STUDENT_B = "5e4d3c2b-1a09-4f8e-8d7c-6b5a4f3e2d02";
const ASSIGNMENT = "7a1b2c3d-1111-4222-8333-444455556666";

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const state: { overview: Answer; grading: Answer } = { overview: { ok: false, status: 500, code: "x" }, grading: { ok: false, status: 503, code: "unavailable" } };
const asked: string[] = [];

vi.mock("../../../../../../src/client/api.ts", async (original) => ({
  ...(await original<object>()),
  goToSignIn: () => {},
  createApi: () => async (id: string): Promise<Answer> => {
    asked.push(id);
    if (id === "teacher.submissions.get") {
      return {
        ok: true, status: 200,
        body: {
          submissions: [
            { studentId: STUDENT_A, documentId: null, submitted: true, revision: 3, requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false },
            { studentId: STUDENT_B, documentId: null, submitted: true, revision: 1, requestedMinute: "2026-12-15T22:00:00.000Z", afterDeadline: true },
          ],
        },
      };
    }
    if (id === "teacher.assignment-overview.get") return state.overview;
    if (id === "teacher.anonymous-grading-second.get") return state.grading;
    if (id === "teacher.assignment-grade.get") return { ok: true, status: 200, body: { eligible: true } };
    if (id === "teacher.anonymous-grading.reveal.post") return { ok: true, status: 200, body: { changed: true } };
    return { ok: false, status: 500, code: "unavailable" };
  },
}));

import { HostContext } from "../../context";
import { workCode } from "../anonymous-grading/codes";
import { anonymousGradingMessages as gradingText } from "../anonymous-grading/messages.hr";
import { bulkText } from "./bulk/messages.hr";
import { TeacherSubmissionsPage } from "./SubmissionsPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const overviewRow = (studentId: string, givenName: string, familyName: string) => ({
  studentId, givenName, familyName, groupName: null, submitted: true,
  requestedMinute: "2026-12-15T21:30:00.000Z", afterDeadline: false, evidenceRecord: null,
});

async function mount(): Promise<string> {
  const host = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    createRoot(host).render(createElement(
      HostContext.Provider,
      { value: { base: "" as never, page: "teacher-submissions" as never, role: null, institution: null } },
      createElement(TeacherSubmissionsPage, { assignmentId: ASSIGNMENT }),
    ));
  });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  return host.textContent ?? "";
}

beforeEach(() => {
  document.body.innerHTML = "";
  asked.length = 0;
  state.grading = { ok: false, status: 503, code: "unavailable" };
});

describe("names on the submissions page (WEB-PREDAJE-IMENA)", () => {
  it("shows the name of each student, not the id", async () => {
    state.overview = {
      ok: true, status: 200,
      body: { students: [overviewRow(STUDENT_A, "Ana", "Primjerić"), overviewRow(STUDENT_B, "Ivo", "Oglednić")] },
    };
    const text = await mount();
    expect(asked).toContain("teacher.assignment-overview.get");
    expect(text).toContain("Ana Primjerić");
    expect(text).toContain("Ivo Oglednić");
    expect(text).not.toContain(STUDENT_A);
    expect(text).not.toContain(STUDENT_B);
  });

  it("a student without a name in the overview gets a neutral label, never the id, and the rest are named", async () => {
    state.overview = {
      ok: true, status: 200,
      body: { students: [overviewRow(STUDENT_A, "Ana", "Primjerić")] },
    };
    const text = await mount();
    expect(text).toContain("Ana Primjerić");
    expect(text).toContain("Student 2");
    expect(text).not.toContain(STUDENT_A);
    expect(text).not.toContain(STUDENT_B);
  });

  it("when the overview read fails the list still shows, with neutral labels and no id", async () => {
    state.overview = { ok: false, status: 500, code: "unavailable" };
    const text = await mount();
    expect(text).toContain("Student 1");
    expect(text).toContain("Student 2");
    expect(text).not.toContain(STUDENT_A);
    expect(text).not.toContain(STUDENT_B);
  });
});

// ANON-OCJENJIVANJE-LOGIKA: graded anonymously the server leaves the names out, and the page shows codes.
describe("codes on the submissions page while grading is anonymous", () => {
  const unnamed = (studentId: string) => ({ ...overviewRow(studentId, "", ""), givenName: null, familyName: null });
  const grading = (value: "off" | "hidden"): Answer =>
    ({ ok: true, status: 200, body: { state: value, changedAt: null, changedByName: null, ungradedCount: 2, worksStarted: true } });

  it("shows each work's code and neither a name nor an id", async () => {
    state.overview = { ok: true, status: 200, body: { students: [unnamed(STUDENT_A), unnamed(STUDENT_B)] } };
    state.grading = grading("hidden");
    const text = await mount();
    expect(text).toContain(`Šifra ${workCode(ASSIGNMENT, STUDENT_A)}`);
    expect(text).toContain(`Šifra ${workCode(ASSIGNMENT, STUDENT_B)}`);
    expect(text).not.toContain("Student 1");
    expect(text).not.toContain(STUDENT_A);
  });

  it("keeps the neutral labels when grading is not anonymous", async () => {
    state.overview = { ok: true, status: 200, body: { students: [unnamed(STUDENT_A), unnamed(STUDENT_B)] } };
    state.grading = grading("off");
    const text = await mount();
    expect(text).toContain("Student 1");
    expect(text).not.toContain("Šifra");
  });

  it("asks for the state only once when every row has a name: for the switch, not for codes", async () => {
    state.overview = { ok: true, status: 200, body: { students: [overviewRow(STUDENT_A, "Ana", "Primjerić")] } };
    await mount();
    expect(asked.filter((id) => id === "teacher.anonymous-grading-second.get")).toHaveLength(1);
  });

  it("offers to hide the names before the first submission, and says why not after it (ARH-S8c)", async () => {
    state.overview = { ok: true, status: 200, body: { students: [unnamed(STUDENT_A), unnamed(STUDENT_B)] } };
    state.grading = grading("hidden");
    const text = await mount();
    expect(text).toContain(gradingText.state.hidden);
    expect(text).toContain(bulkText.idleHidden);
    state.overview = { ok: true, status: 200, body: { students: [overviewRow(STUDENT_A, "Ana", "Primjerić"), overviewRow(STUDENT_B, "Ivo", "Oglednić")] } };
    state.grading = grading("off");
    document.body.innerHTML = "";
    const named = await mount();
    expect(named).toContain(gradingText.tooLate);
    expect(named).not.toContain(gradingText.actions.enable);
    expect(named).not.toContain(bulkText.idleHidden);
    expect(named).toContain(bulkText.idle);
    const waiting = { submitted: false, requestedMinute: null, afterDeadline: null };
    state.overview = { ok: true, status: 200, body: { students: [{ ...overviewRow(STUDENT_A, "Ana", "Primjerić"), ...waiting }] } };
    document.body.innerHTML = "";
    const early = await mount();
    expect(early).toContain(gradingText.actions.enable);
    expect(early).not.toContain(gradingText.tooLate);
    // A list that cannot be read says nothing about submissions, so nothing is offered or claimed.
    state.overview = { ok: false, status: 500, code: "unavailable" };
    document.body.innerHTML = "";
    const unread = await mount();
    expect(unread).toContain(gradingText.state.off);
    expect(unread).not.toContain(gradingText.actions.enable);
    expect(unread).not.toContain(gradingText.tooLate);
  });

  it("reads every list again once the names are shown (ARH-S8c)", async () => {
    state.overview = { ok: true, status: 200, body: { students: [unnamed(STUDENT_A), unnamed(STUDENT_B)] } };
    state.grading = { ok: true, status: 200, body: { state: "hidden", changedAt: null, changedByName: null, ungradedCount: 0, worksStarted: true } };
    await mount();
    const press = async (label: string) => {
      const button = [...document.querySelectorAll("button")].find((b) => b.textContent === label);
      if (button === undefined) throw new Error(`no button ${label}`);
      await act(async () => { button.click(); await new Promise((resolve) => setTimeout(resolve, 0)); });
    };
    await press(gradingText.actions.reveal);
    expect(asked).not.toContain("teacher.anonymous-grading.reveal.post");
    asked.length = 0;
    state.overview = { ok: true, status: 200, body: { students: [overviewRow(STUDENT_A, "Ana", "Primjerić"), overviewRow(STUDENT_B, "Ivo", "Oglednić")] } };
    state.grading = { ok: true, status: 200, body: { state: "revealed", changedAt: null, changedByName: null, ungradedCount: 0, worksStarted: true } };
    await press(gradingText.actions.reveal);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(asked).toEqual(expect.arrayContaining(["teacher.anonymous-grading.reveal.post", "teacher.submissions.get", "teacher.assignment-overview.get"]));
    const text = document.body.textContent ?? "";
    expect(text).toContain("Ana Primjerić");
    expect(text).toContain(gradingText.done.reveal);
    expect(text).not.toContain(workCode(ASSIGNMENT, STUDENT_A));
  });
});
