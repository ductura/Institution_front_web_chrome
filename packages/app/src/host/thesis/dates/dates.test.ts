// @vitest-environment jsdom
// EF-101: the order, the labels and the reads of the "Datumi" section. Every id and text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { StudentMilestone } from "../../../../../../src/client/milestone-submit";
import { registeredSections } from "../sections";
import { datesHr as t } from "./messages.hr";
import { dateEntries } from "./model";
import { readDates, section } from "./section";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOC = "izmisljeni-rad";
const m = (id: string, extra: Partial<StudentMilestone> = {}): StudentMilestone => ({
  id, title: `Etapa ${id}`, description: "", dueAt: "2027-02-01T00:00:00Z", state: "not_submitted", everSubmitted: false,
  submittedRevisionId: null, submittedAt: null, revisionComment: null, revisionDueAt: null, revisionRequestedAt: null,
  approvedAt: null, approvalMessage: null, ...extra,
});
const work = { workId: DOC, dueAt: "2027-05-01T10:00:00Z", submittedAt: "2027-04-20T10:00:00Z" };

type Answer = { ok: boolean; status: number; code: string; body?: unknown };
const ok = (body: unknown): Answer => ({ ok: true, status: 200, code: "", body });
const no = (status: number, code: string): Answer => ({ ok: false, status, code });
function api(over: Partial<Record<string, Answer>> = {}) {
  const answers: Record<string, Answer> = {
    "work.milestone-states.get": ok({ milestones: [m("1", { submittedAt: "2027-01-20T09:00:00Z" })] }),
    "student-work.works.get": ok({ works: [work, { ...work, workId: "drugi-rad", dueAt: "2026-01-01T00:00:00Z" }] }),
    "work.thesis-stage.get": ok({ stage: "defense_scheduled", defenseAt: "2027-06-10T08:00:00Z", changedAt: null, changedByPart: null }),
    ...over,
  };
  return (async (route: string) => answers[route]) as unknown as Parameters<typeof readDates>[2];
}

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("dates of a work", () => {
  it("orders all four kinds by time, only from this work", async () => {
    const read = await readDates(DOC, "student", api());
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.value.map((e) => [e.kind, e.label])).toEqual([
      ["draft", "stageSent"], ["plan", "stageDue"], ["submission", "workSent"], ["submission", "workDue"], ["defence", "defence"],
    ]);
  });

  it("takes the new date of a returned stage and leaves out missing or broken ones", () => {
    const returned = m("1", { state: "revision_requested", revisionDueAt: "2027-03-01T00:00:00Z" });
    expect(dateEntries([returned], null, null).map((e) => e.at)).toEqual(["2027-03-01T00:00:00Z"]);
    expect(dateEntries([m("2", { dueAt: null })], null, "nije datum")).toEqual([]);
  });

  it("says when each date is and what kind it is", async () => {
    const read = await readDates(DOC, "student", api());
    if (read.kind !== "ready") throw new Error(read.kind);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(h(section.View, { documentId: DOC, role: "student", value: read.value, reload: () => {} })); });
    const rows = [...host.querySelectorAll("li")].map((li) => li.textContent);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toContain(`${t.kinds.draft}${t.stageSent}: Etapa 1`);
    expect(rows[4]).toContain(`${t.kinds.defence}${t.defence}`);
    expect(host.querySelectorAll("time[datetime]")).toHaveLength(5);
  });

  it("keeps absent, denied and failed apart", async () => {
    expect((await readDates(DOC, "mentor", api())).kind).toBe("notFound");
    expect((await readDates(DOC, "student", api({ "work.thesis-stage.get": no(404, "not_found") }))).kind).toBe("notFound");
    expect((await readDates(DOC, "student", api({ "work.milestone-states.get": no(404, "not_found") }))).kind).toBe("notFound");
    for (const route of ["work.milestone-states.get", "student-work.works.get", "work.thesis-stage.get"]) {
      expect((await readDates(DOC, "student", api({ [route]: no(503, "unavailable") }))).kind).toBe("unavailable");
      expect((await readDates(DOC, "student", api({ [route]: no(401, "unauthorized") }))).kind).toBe("unavailable");
    }
    const none = await readDates(DOC, "student", api({
      "work.milestone-states.get": ok({ milestones: [] }),
      "student-work.works.get": ok({ works: [] }),
      "work.thesis-stage.get": ok({ stage: "none", defenseAt: null, changedAt: null, changedByPart: null }),
    }));
    expect(none.kind).toBe("empty");
  });

  it("is part of the panel", () => {
    expect(registeredSections.map((s) => s.id)).toContain(section.id);
  });
});
