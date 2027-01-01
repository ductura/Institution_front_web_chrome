// @vitest-environment jsdom
// NTE-PLO-1 "Što danas": the port over createApi with a stand-in transport, on the screen. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createApi } from "../../../../../../../src/client/api";
import { HostContext, type HostValue } from "../../../context";
import { todayMessages as t } from "./messages.hr";
import { todayPort, type TodayPort } from "./port";
import Today from "./Today";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/zbirni-pregled" }, role: "teacher" } as unknown as HostValue;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const K = id(1), A = id(2), S1 = id(3), S2 = id(4), S3 = id(5), D1 = id(6), D2 = id(7), D3 = id(8);
const student = (studentId: string, documentId: string, graded: boolean) => ({
  studentId, givenName: "Iva", familyName: "Oglednić", groupName: null,
  assignments: [{ assignmentId: A, documentId, workState: "submitted", title: "Ogledni zadatak", workType: "seminar_paper", lastActivityAt: null, graded }],
});
const submission = (studentId: string, documentId: string, minute: string, late: boolean) =>
  ({ studentId, documentId, submitted: true, revision: 1, requestedMinute: minute, afterDeadline: late });
const row = (studentId: string, givenName: string) =>
  ({ studentId, givenName, familyName: "Oglednić", groupName: null, submitted: true, requestedMinute: null, afterDeadline: null, evidenceRecord: "continuous" });
const EMPTY: Record<string, unknown> = {
  "/teacher/courses": { courses: [] }, "/teacher/mentorship-requests": { requests: [] }, "/conversations": { conversations: [], nextBefore: null },
};
const FULL: Record<string, unknown> = {
  ...EMPTY,
  "/teacher/courses": { courses: [{ id: K, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [
    { id: A, title: "Ogledni zadatak", workType: "seminar_paper", opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-12-15T22:59:00.000Z", currentVersion: 1, enrolledStudents: 3 },
  ] }] },
  [`/teacher/courses/${K}/students`]: { students: [student(S1, D1, false), student(S2, D2, false), student(S3, D3, true)] },
  [`/teacher/assignments/${A}/submissions`]: { submissions: [
    submission(S1, D1, "2026-12-16T09:00:00.000Z", true), submission(S2, D2, "2026-12-01T09:00:00.000Z", false), submission(S3, D3, "2026-11-01T09:00:00.000Z", false),
  ] },
  [`/teacher/assignments/${A}/extension-requests`]: { requests: [] },
  [`/teacher/assignments/${A}/overview`]: { students: [row(S1, "Ana"), row(S2, "Bruno"), row(S3, "Cvita")] },
};

/** A path not answered is a failed read. The last segment also matches, so a second route of the same read is covered. */
const port = (answers: Record<string, unknown>): TodayPort => todayPort({ course: null, task: null }, () => createApi({
  baseUrl: "http://127.0.0.1:1",
  fetchImpl: async (input) => {
    const path = new URL(String(input instanceof Request ? input.url : input)).pathname.replace(/^\/api\/v1/, "");
    const body = answers[path];
    return new Response(JSON.stringify(body ?? { code: "unavailable" }), { status: body === undefined ? 503 : 200, headers: { "content-type": "application/json" } });
  },
}));

describe("Što danas", () => {
  it("uses the v2 queue without restoring identities from the course roster", async () => {
    const host = await mount(port({ ...FULL, "/teacher/pending-summary-v2": {
      works: { total:1, late:0, items:[{assignmentId:A,title:"Anonimni rad",courseName:null,documentId:D1,
        student:null,submittedAt:null,afterDeadline:null,gradeDraft:true}] },
      deadlineRequests:{total:0,items:[]},mentorshipRequests:{total:0,items:[]},
      questions:{total:1,items:[{assignmentId:A,title:"Upit",courseName:null,documentId:D2,student:null,waitingSince:null}]},
    }}));
    expect(host.textContent).toContain("Anonimni rad");
    expect(host.textContent).toContain("Pitanje uz rad");
    expect(host.textContent).not.toContain("Oglednić");
    expect(host.querySelector('a[href$="/nastavnik/rad/' + D2 + '"]')).not.toBeNull();
  });
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  async function mount(p: TodayPort) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(h(HostContext.Provider, { value: HOST }, h(Today, { port: p }))); });
    return host;
  }
  const settle = async () => { for (let i = 0; i < 30; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

  it("lists who has not submitted an assignment past its deadline, and no name when the names cannot be read", async () => {
    const none = (studentId: string) => ({ studentId, documentId: null, submitted: false, revision: null, requestedMinute: null, afterDeadline: null });
    const answers = { ...FULL,
      [`/teacher/assignments/${A}/submissions`]: { submissions: [submission(S1, D1, "2026-12-01T09:00:00.000Z", false), none(S2)] },
      [`/teacher/assignments/${A}/overview`]: { students: [{ ...row(S2, "Bruno"), submitted: false, evidenceRecord: null }] } };
    const host = await mount(port(answers));
    await settle();
    const section = host.querySelector("[data-testid=today-missing]")!;
    expect(section.textContent).toContain("nije predano: 1");
    expect([...section.querySelectorAll("details li")].map((li) => li.textContent)).toEqual(["Bruno Oglednić"]);
    act(() => root?.unmount()); document.body.innerHTML = "";
    const { [`/teacher/assignments/${A}/overview`]: gone, ...unnamed } = answers;
    const other = await mount(port(unnamed));
    await settle();
    expect(other.querySelector("[data-testid=today-missing]")?.textContent).toContain("nije predano: 1");
    expect(other.querySelector("[data-testid=today-missing] details")).toBeNull();
    expect(other.textContent).toContain(t.partial);
  });

  it("says it is loading", async () => {
    const host = await mount({ read: () => new Promise(() => {}) });
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.loading);
  });

  it("lists ungraded works oldest first with a link to each, and counts the late ones", async () => {
    const host = await mount(port(FULL));
    await settle();
    const links = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(links).toEqual([`/aplikacija/nastavnik/rad/${D2}`, `/aplikacija/nastavnik/rad/${D1}`]);
    expect(host.textContent).toContain(`Ogledni zadatak, ${t.late}`);
    expect(host.textContent).not.toContain("Cvita");
  });

  it("says in the headline how many things wait, and no number when a part is missing", async () => {
    const read = { kind: "ready" as const, partial: false, works: [], requests: [], mentorships: [], upcoming: [], courses: [], missing: [],
      questions: [{ id: id(9), title: "Ogledni razgovor", unread: 1 }] };
    const host = await mount({ read: async () => read });
    await settle();
    expect(host.querySelector("h2")?.textContent).toBe(t.headline(1));
    act(() => root?.unmount());
    const part = await mount({ read: async () => ({ ...read, partial: true }) });
    await settle();
    expect(part.querySelector("h2")?.textContent).toBe(t.title);
  });

  it("says nothing waits only when every read answered", async () => {
    const host = await mount(port(EMPTY));
    await settle();
    expect(host.querySelector("[data-testid='today-empty']")?.textContent).toBe(t.empty);
  });

  it("a failed part is said, never shown as empty", async () => {
    const host = await mount(port({ ...EMPTY, "/conversations": undefined }));
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.partial);
    expect(host.querySelector("[data-testid='today-empty']")).toBeNull();
  });

  it("offers a retry when the courses cannot be read", async () => {
    const host = await mount(port({}));
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.unavailable);
    expect(host.querySelector("button")?.textContent).toBe(t.retry);
  });
});
