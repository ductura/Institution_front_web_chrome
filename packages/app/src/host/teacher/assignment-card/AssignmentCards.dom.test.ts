// @vitest-environment jsdom
// WEB-NUZ-NZ NZ-1 and NZ-2: the course card as a teacher meets it. Every entry of an assignment is a link to a
// page of the host; "Produljenje roka…" and "Izvoz za Merlin…" ask which assignment (a passed one too);
// `?kod=` opens dk-h for the holder; a collaborator gets no entry that writes. Invented data only.
import { enrolmentQrMessages } from "../enrolment-qr/messages.hr";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as assignment from "../../../../../../src/client/teacher-assignment";
import * as aggregate from "../course-aggregate/port";
import * as calendar from "../calendar/port";
import { NewAnnouncement, TeacherDashboard } from "./TeacherDashboard";
import { serverPort, type PostOutcome } from "../n04/announcements/model";
import * as practice from "../practice-journal/read";
import * as queue from "./dashboard-queue";
import * as mentorship from "../../../../../../src/client/mentorship-requests";
import { HostContext, type HostValue } from "../../context";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { forgetTeamReads } from "../teaching-team/team-read";
import { AssignmentCards, CourseListCards, courseViews } from "./AssignmentCards";
import { assignmentCardMessages as t } from "./messages.hr";

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const search = { value: "" };
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => undefined }), useSearchParams: () => new URLSearchParams(search.value) }));
const role = { value: "holder" as "holder" | "assistant" | "forbidden" };
const teamReads = vi.hoisted(() => ({ count: 0 }));
vi.mock("../../../../../../src/client/teaching-team", () => ({
  createTeachingTeam: () => ({
    read: async () => {
      teamReads.count++;
      return role.value === "forbidden" ? { kind: "forbidden" } : { kind: "ready", view: role.value === "holder"
        ? { role: "holder", students: [], groups: [], assistantIds: [] }
        : { role: "assistant", groups: [] } };
    },
  }),
}));

const K1 = "00000000-0000-4000-8000-0000000000c1";
const A1 = "00000000-0000-4000-8000-0000000000a1";
const A2 = "00000000-0000-4000-8000-0000000000a2";
const task = (id: string, title: string, dueAt: string) => ({
  id, title, workType: "essay", opensAt: "2026-10-01T08:00:00.000Z", dueAt, currentVersion: 1, enrolledStudents: 3,
});
const COURSE = {
  id: K1, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "partially_allowed",
  assignments: [task(A1, "Kućno kompostiranje", "2099-12-15T22:59:00.000Z"), task(A2, "Prikaz članka", "2020-11-08T22:59:00.000Z")],
} as unknown as TeacherCourse;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;

describe("N-01 course card entries (NZ-1, NZ-2)", () => {
  let root: Root | undefined;
  beforeEach(() => {
    search.value = "";
    role.value = "holder";
    forgetTeamReads();
    // The practice flag reads institution.assignment.get; here it fails, so no badge.
    vi.stubGlobal("fetch", async () => { throw new Error("offline"); });
  });
  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });

  async function mount() {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentCards, { courses: [COURSE], here: "/aplikacija/nastavnik/moji-kolegiji" })));
    });
    return host;
  }
  // Daniel 8. 12.: the entries are behind the card's chevron; "Brz put kroz radove" is the card's own link.
  const more = (host: HTMLElement, title: string) => host.querySelector(`button[aria-label="${t.detailsFor}: ${title}"]`) as HTMLButtonElement;
  async function links(host: HTMLElement, title: string) {
    if (more(host, title).getAttribute("aria-expanded") !== "true") await act(async () => more(host, title).click());
    const entries = [...host.querySelectorAll(`[aria-label="${t.taskActions}: ${title}"] a`)];
    const own = host.querySelector(`a[aria-label="${t.fastPath}: ${title}"]`);
    return [...entries, ...(own ? [own] : [])].map((a) => [a.textContent, a.getAttribute("href")]);
  }
  const button = (host: HTMLElement, name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;

  it("keeps the announcement open on its course until the server answers", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    let resolve!: (outcome: PostOutcome) => void;
    const pending = new Promise<PostOutcome>(done => { resolve = done; });
    const post = vi.spyOn(serverPort, "post").mockReturnValue(pending);
    const groups = vi.spyOn(serverPort, "groups").mockResolvedValue([]);
    try {
      await act(async () => root?.render(h(NewAnnouncement, { courses: [COURSE, { ...COURSE, id: "c2" }] })));
      await act(async () => host.querySelector("button")!.click());
      const dialog = host.querySelector("dialog")!;
      const picker = dialog.querySelector("select")!;
      for (const control of [dialog.querySelector("input")!, dialog.querySelector("textarea")!]) {
        await act(async () => {
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")!.set!.call(control, "Ogledna objava");
          control.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }
      await act(async () => button(dialog, "Pregled").click());
      await act(async () => button(dialog, "Objavi").click());
      expect(post).toHaveBeenCalledTimes(1);
      expect(post.mock.calls[0]?.[0]).toBe(K1);
      expect(picker.disabled).toBe(true);
      const close = dialog.querySelector<HTMLButtonElement>('button[aria-label="Zatvori"]')!;
      await act(async () => {
        close.click();
        dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
      });
      expect(host.querySelector("dialog")).toBe(dialog);
      await act(async () => resolve({ kind: "unknown" }));
      expect(picker.disabled).toBe(false);
      expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
      await act(async () => close.click());
      expect(host.querySelector("dialog")).toBeNull();
    } finally {
      post.mockRestore();
      groups.mockRestore();
    }
  });

  it("shows the course setting and related links without expanding the advanced controls", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentCards, {
        courses: [COURSE], here: "/aplikacija/nastavnik/moji-kolegiji/" + K1, head: false,
        setting: (course) => h("input", { type: "checkbox", "aria-label": course.name }),
      })));
    });
    const checkbox = host.querySelector(`input[aria-label="${COURSE.name}"]`);
    expect(checkbox).not.toBeNull();
    expect(checkbox?.closest("details")).toBeNull();
    expect(host.querySelector('a[href="/aplikacija/nastavnik/kolegiji-i-kodovi"]')).not.toBeNull();
    expect(host.querySelector(`a[href="/aplikacija/nastavnik/moji-kolegiji/${K1}/popis-studenata"]`)).not.toBeNull();
    expect(host.querySelector(`a[aria-label="${t.fastPath}: Prikaz članka"]`)).not.toBeNull();
  });

  it("SKP-9: a course the caller is not on says nothing about it, offers no writing entry and asks once", async () => {
    role.value = "forbidden";
    teamReads.count = 0;
    const host = await mount();
    await mount();
    expect(teamReads.count).toBe(1);
    expect(host.querySelector('[role="alert"]')?.textContent ?? "").toBe("");
    expect(host.querySelector('a[href*="/zadatak/novi"]')).toBeNull();
    expect(host.textContent).not.toMatch(/forbidden|403|greška/i);
    expect((await links(host, "Prikaz članka")).map(([label]) => label)).not.toContain("Uredi (nova verzija)");
  });

  it("gives every assignment its seven entries, each a page of the host", async () => {
    const host = await mount();
    expect(await links(host, "Prikaz članka")).toEqual([
      ["Predaje", `/aplikacija/nastavnik/zadatak/${A2}/predaje`],
      ["Uredi (nova verzija)", `/aplikacija/nastavnik/zadatak/${A2}/uredi`],
      ["Dupliciraj zadatak", `/aplikacija/nastavnik/zadatak/${A2}/uredi?kopiraj=1`],
      ["Međurokovi", `/aplikacija/nastavnik/zadatak/${A2}/uredi?medurokovi=1`],
      ["Produljenje", `/aplikacija/nastavnik/zadatak/${A2}/produljenje`],
      ["Izvoz", `/aplikacija/nastavnik/zadatak/${A2}/merlin`],
      ["Brz put kroz radove", `/aplikacija/nastavnik/brz-put?zadatak=${A2}`],
    ]);
    const overview = [...host.querySelectorAll("a")].find((a) => a.textContent === t.overview)!;
    expect(overview.getAttribute("href")).toBe(`/aplikacija/nastavnik/zbirni-pregled?kolegij=${K1}`);
  });

  it("Daniel 8. 12.: the course is a group head and each assignment a card with one link, the rest behind the chevron", async () => {
    const host = await mount();
    const head = host.querySelector(`h2#kolegij-${K1}`)!;
    expect(head.textContent).toContain("Ogledni kolegij");
    const cards = [...host.querySelectorAll("ul[role=list] > li")];
    expect(cards.map((card) => card.querySelector("a")?.textContent)).toEqual(["Brz put kroz radove", "Brz put kroz radove"]);
    expect(cards[1]?.textContent).toContain(`${t.due} 8. 11. 2020. u 23:59, ${t.deadlinePassed}`);
    expect(more(host, "Prikaz članka").getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector(`[aria-label="${t.taskActions}: Prikaz članka"]`)).toBeNull();
    await act(async () => more(host, "Prikaz članka").click());
    expect(more(host, "Prikaz članka").getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector(`[aria-label="${t.taskActions}: Prikaz članka"]`)).not.toBeNull();
  });

  it("asks which assignment for an extension, offers a passed one and goes to its page", async () => {
    const host = await mount();
    await act(async () => button(host, t.extension).click());
    const dialog = host.querySelector("dialog")!;
    expect(dialog.textContent).toContain(t.pickLead.extension);
    const select = dialog.querySelector("select")!;
    expect([...select.options].map((o) => o.textContent)).toEqual([t.pickPlaceholder, "Kućno kompostiranje, rok 15. 12. 2099. u 23:59", "Prikaz članka, rok je prošao"]);
    await act(async () => button(host, t.pickGo).click());
    expect(dialog.textContent).toContain(t.pickNone);
    await act(async () => {
      select.value = A2;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const go = [...dialog.querySelectorAll("a")].find((a) => a.textContent === t.pickGo)!;
    expect(dialog.querySelector("[data-selected-task]")?.textContent).toBe("Prikaz članka, rok 8. 11. 2020. u 23:59");
    expect(go.getAttribute("href")).toBe(`/aplikacija/nastavnik/zadatak/${A2}/produljenje`);
  });

  it("asks which assignment for the Merlin export", async () => {
    const host = await mount();
    await act(async () => button(host, t.merlin).click());
    const select = host.querySelector("dialog select") as HTMLSelectElement;
    await act(async () => {
      select.value = A1;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const go = [...host.querySelectorAll("dialog a")].find((a) => a.textContent === t.pickGo)!;
    expect(host.querySelector("[data-selected-task]")?.textContent).toBe("Kućno kompostiranje, rok 15. 12. 2099. u 23:59");
    expect(go.getAttribute("href")).toBe(`/aplikacija/nastavnik/zadatak/${A1}/merlin`);
  });

  it("opens dk-h for the holder when the empty roster sent `?kod=`", async () => {
    search.value = `kod=${K1}`;
    const host = await mount();
    expect(host.querySelector("dialog")?.textContent).toContain(t.dialogLead);
  });

  // NZ-13: state, deadline, revocation, copy and instruction of the enrolment code.
  function stubServer(state: unknown, onPost: (url: string, body: string) => unknown = () => ({ revoked: true })) {
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: URL | string, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      const body = url.includes("enrollment-code/state") ? state
        : url.includes("enrollment-code/revocation") ? onPost(url, String(init?.body))
        : url.includes("enrollment-code") ? { code: "ABCD-1234-ABCD-1234" } : null;
      if (body === null) throw new Error("offline");
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    });
    return calls;
  }

  it("NZ-13: the holder sees until when the code is valid and can revoke it after a confirmation", async () => {
    const calls = stubServer({ current: { validUntil: "2099-12-01T22:59:00.000Z" } });
    const host = await mount();
    expect(host.textContent).toContain("Vrijedi do 1. 12. 2099. u 23:59.");
    await act(async () => button(host, t.revokeCode).click());
    const dialog = host.querySelector("dialog")!;
    expect(dialog.textContent).toContain(t.revokeLead);
    expect(calls.filter((c) => c.includes("revocation"))).toEqual([]);
    await act(async () => [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.revokeCode)!.click());
    expect(calls.filter((c) => c.startsWith("POST") && c.includes("revocation"))).toHaveLength(1);
    expect(host.textContent).toContain(t.codeNone);
    expect(button(host, t.revokeCode)).toBeUndefined();
  });

  it("NZ-13: an expired code says so and is not offered for revocation", async () => {
    stubServer({ current: { validUntil: "2020-01-01T22:59:00.000Z" } });
    const host = await mount();
    expect(host.textContent).toContain("Istekao 1. 1. 2020. u 23:59.");
    expect(button(host, t.revokeCode)).toBeUndefined();
  });

  it("NZ-13: a state that cannot be read says so and never claims there is no code", async () => {
    vi.stubGlobal("fetch", async () => { throw new Error("offline"); });
    const host = await mount();
    expect(host.textContent).toContain(t.codeUnknown);
    expect(host.textContent).not.toContain(t.codeNone);
  });

  it("NZ-13: a new code asks for the deadline, refuses a past one, shows the code once with copy and the instruction", async () => {
    stubServer({ current: null });
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const host = await mount();
    await act(async () => button(host, t.newCode).click());
    const dialog = host.querySelector("dialog")!;
    const field = dialog.querySelector("input[type=datetime-local]") as HTMLInputElement;
    expect(field).not.toBeNull();
    const setField = async (value: string) => act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await setField("2020-01-01T10:00");
    await act(async () => [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.issue)!.click());
    expect(dialog.textContent).toContain(t.validUntilInvalid);
    await setField("2099-12-14T23:59");
    await act(async () => [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.issue)!.click());
    expect(host.textContent).toContain("ABCD-1234-ABCD-1234");
    expect(host.textContent).toContain(t.codeHowTo);
    expect(host.textContent).toContain("Vrijedi do 14. 12. 2099. u 23:59.");
    await act(async () => button(host, t.copyCode).click());
    expect(writeText).toHaveBeenCalledWith("ABCD-1234-ABCD-1234");
    expect(host.textContent).toContain(t.copied);
    // NTE-KOD-2: the QR of the just-issued code is offered, drawn only after the teacher asks for it.
    expect(host.querySelector("svg[role=img]")).toBeNull();
    await act(async () => button(host, enrolmentQrMessages.show).click());
    expect(host.querySelector(`svg[aria-label="${enrolmentQrMessages.alt}"]`)).not.toBeNull();
  });

  it("a lost reply to a new code is asked for once and never leaves the old code standing as valid", async () => {
    const posts: string[] = [];
    vi.stubGlobal("fetch", async (input: URL | string, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST") posts.push(url);
      if (!url.includes("enrollment-code/state")) throw new Error("offline");
      return Response.json({ current: { validUntil: "2099-12-01T22:59:00.000Z" } });
    });
    const host = await mount();
    expect(host.textContent).toContain("Vrijedi do 1. 12. 2099. u 23:59.");
    await act(async () => button(host, t.newCode).click());
    const dialog = host.querySelector("dialog")!;
    const field = dialog.querySelector("input[type=datetime-local]") as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "2099-12-14T23:59");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => [...dialog.querySelectorAll("button")].find((b) => b.textContent === t.issue)!.click());
    expect(posts).toHaveLength(1);
    expect(host.textContent).toContain(t.codeUnknown);
    expect(host.textContent).not.toContain("Vrijedi do 1. 12. 2099. u 23:59.");
  });

  it("a collaborator reads only: Predaje and Brz put, no chooser and no dk-h", async () => {
    role.value = "assistant";
    search.value = `kod=${K1}`;
    const host = await mount();
    expect((await links(host, "Kućno kompostiranje")).map(([label]) => label)).toEqual(["Predaje", "Brz put kroz radove"]);
    expect(button(host, t.extension)).toBeUndefined();
    expect(button(host, t.merlin)).toBeUndefined();
    expect(host.querySelector("dialog")).toBeNull();
  });
});

// Daniel 9. 12.: N-01 lists each course as one compact card whose only entry opens the course page.
describe("N-01 compact course list", () => {
  let root: Root | undefined;
  beforeEach(() => {
    search.value = "";
    role.value = "holder";
    forgetTeamReads();
  });
  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows the name, the year and the tasks, and one link to the course page", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseListCards, { courses: [COURSE] })));
    });
    // DIZ-MIRNO-KOLEGIJI: calm rows in a named list; one course shows no views.
    expect(host.querySelector(`ul[aria-label="${t.title}"] li`)?.textContent).toContain("Ogledni kolegij");
    expect(host.querySelector(`[aria-label="${t.viewsLabel}"]`)).toBeNull();
    expect(host.textContent).toContain("2026/2027");
    expect(host.textContent).toContain("2 zadatka");
    expect(host.textContent).toContain("Kućno kompostiranje");
    const open = [...host.querySelectorAll("li a")].map((a) => [a.textContent, a.getAttribute("href")]);
    expect(open).toEqual([[t.openCourse, `/aplikacija/nastavnik/moji-kolegiji/${K1}`]]);
    const heading = host.querySelector<HTMLButtonElement>("section[data-appearance-card] > button[aria-expanded]")!;
    expect(heading.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("li a")?.closest("[hidden]")).not.toBeNull();
    await act(async () => heading.click());
    expect(host.querySelector("li a")?.closest("[hidden]")).toBeNull();
    expect(host.querySelector("li button")).toBeNull();
  });

  async function dashboard(courses: TeacherCourse[] = [COURSE]) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    vi.spyOn(calendar, "readCalendar").mockResolvedValue({ kind: "ready", items: [] });
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(TeacherDashboard, {
        courses, now: Date.parse("2026-12-16T10:00:00Z"),
      })));
    });
    return host;
  }

  it("keeps the first review, mentorship inbox and journal in view and groups only the remaining links", async () => {
    vi.spyOn(queue, "reviewQueue").mockResolvedValue({ incomplete: false, rows: [
      { assignmentId: A1, title: "Kompostiranje", count: null, student: "prvi" },
      { assignmentId: A2, title: "Prikaz članka", count: 4, student: "drugi" },
    ] });
    vi.spyOn(mentorship, "readMentorshipRequests").mockResolvedValue({
      kind: "ready", requests: [{ requestId: "test", studentName: "Ana Test", workType: "essay", requestedAt: "2026-01-01" }],
    });
    vi.spyOn(practice, "readPlacements").mockResolvedValue({ kind: "ok", placements:
      ["prva", "druga"].map(placementId => ({
        placementId, mentorshipId: placementId, organisationName: "Škola " + placementId,
        startsOn: "2026-01-01", endsOn: "2026-01-10", entryCount: 2, signedThrough: null,
      })),
    });
    const host = await dashboard();
    const area = host.querySelector('section[aria-label="Na redu"]')!;
    const primary = [...area.querySelectorAll("a")].filter(a => !a.closest("details"));
    const base = "/aplikacija/nastavnik";
    expect(primary.map(a => a.getAttribute("href"))).toEqual([
      base + "/brz-put?zadatak=" + A1 + "&student=prvi",
      base + "/radovi-uz-mentora#zahtjevi",
      base + "/radovi-uz-mentora/dnevnik-prakse#praksa-prva",
    ]);
    expect(primary[0]?.querySelector("b")?.textContent).toBe("–");
    const more = area.querySelector("details")!;
    expect(more.open).toBe(false);
    const summary = more.querySelector("summary")!;
    expect(summary.textContent).toBe("Ostale obveze (2)");
    await act(async () => summary.click());
    expect(more.open).toBe(true);
    expect([...more.querySelectorAll("a")].map(a => a.getAttribute("href"))).toEqual([
      base + "/brz-put?zadatak=" + A2 + "&student=drugi",
      base + "/radovi-uz-mentora/dnevnik-prakse#praksa-druga",
    ]);
    const week = host.querySelector('section[aria-label="Ovaj tjedan"]')!;
    const link = () => week.querySelector("a")?.getAttribute("href");
    expect(link()).toBe(base + "/kalendar?dan=2026-12-16");
    const monday = week.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    await act(async () => monday.click());
    expect(link()).toBe(base + "/kalendar?dan=2026-12-14");
    expect(monday.getAttribute("aria-pressed")).toBe("true");
    expect(more.open).toBe(true);
    expect(calendar.readCalendar).toHaveBeenCalledTimes(1);
  });

  it("keeps direct course links but hides totals and charts when one group is too small", async () => {
    vi.spyOn(queue, "reviewQueue").mockResolvedValue({ incomplete: false, rows: [] });
    vi.spyOn(mentorship, "readMentorshipRequests").mockResolvedValue({ kind: "ready", requests: [] });
    vi.spyOn(practice, "readPlacements").mockResolvedValue({ kind: "ok", placements: [] });
    vi.stubGlobal("IntersectionObserver", class {
      constructor(private readonly callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() { this.callback([{ isIntersecting: true }]); }
      disconnect() {}
    });
    const version = (courseId: string) => ({
      kind: "ready", value: { courseId, isPractice: false },
    } as Awaited<ReturnType<typeof assignment.readAssignmentVersion>>);
    vi.spyOn(assignment, "readAssignmentVersion")
      .mockResolvedValueOnce(version(K1)).mockResolvedValueOnce(version("c2"));
    const read = vi.fn(async (courseId: string) => ({
      kind: "ready" as const, data: { students: 21, counts: courseId === K1
        ? { submitted: 10, inProgress: 10, notStarted: 1 }
        : { submitted: 10, inProgress: 6, notStarted: 5 } },
    }));
    vi.spyOn(aggregate, "courseAggregatePort").mockReturnValue({ read });
    const host = await dashboard([COURSE, { ...COURSE, id: "c2", name: "Drugi kolegij" }]);
    expect(read).toHaveBeenCalledTimes(2);
    const course = (id: string) => host.querySelector(`a[href="/aplikacija/nastavnik/moji-kolegiji/${id}"]`)!;
    expect(course(K1).textContent).toContain(COURSE.name);
    expect(course(K1).textContent).not.toContain("od 21 predano");
    expect(course(K1).querySelector('[role="img"]')).toBeNull();
    expect(course("c2").textContent).toContain("10 od 21 predano");
    expect(course("c2").querySelector('[role="img"]')).not.toBeNull();
    expect(host.querySelector('section[aria-label="Na redu"] details')).toBeNull();
  });

  it("selects a day without navigation and links to the correct mentorship inbox", async () => {
    vi.spyOn(mentorship, "readMentorshipRequests").mockResolvedValueOnce({
      kind: "ready", requests: [{ requestId: "test", studentName: "Ana Test", workType: "essay", requestedAt: "2026-01-01" }],
    });
    vi.spyOn(practice, "readPlacements").mockResolvedValueOnce({kind: "ok", placements: [{
      placementId: "abc", mentorshipId: "m1", organisationName: "Škola", startsOn: "2026-01-01",
      endsOn: "2026-01-10", entryCount: 2, signedThrough: null,
    }]});
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseListCards, { courses: [COURSE] })));
    });
    const days = [...host.querySelectorAll<HTMLButtonElement>('section[aria-label="Ovaj tjedan"] button[aria-pressed]')];
    expect(days).toHaveLength(7);
    const next = days.find(day => day.getAttribute("aria-pressed") === "false")!;
    await act(async () => next.click());
    expect(days.filter(day => day.getAttribute("aria-pressed") === "true")).toEqual([next]);
    expect(host.querySelector('a[href$="/radovi-uz-mentora#zahtjevi"]')).not.toBeNull();
    expect(host.querySelector('a[href$="/radovi-uz-mentora/dnevnik-prakse#praksa-abc"]')).not.toBeNull();
  });

  it("offers a first step and keeps pending mentorships when there are no courses", async () => {
    vi.spyOn(mentorship, "readMentorshipRequests").mockResolvedValueOnce({
      kind: "ready", requests: [{ requestId: "test", studentName: "Ana Test", workType: "essay", requestedAt: "2026-01-01" }],
    });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseListCards, { courses: [] })));
    });
    expect(host.querySelector("h2")?.textContent).toBe(t.empty);
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/nastavnik/zadatak/novi");
    expect(host.textContent).not.toContain("Pregled radova");
    expect(host.querySelector('a[href$="#zahtjevi"]')?.textContent).toContain("Ana Test");
    expect(host.textContent).not.toContain("Ogledni podaci");
  });

  it("links only future deadlines in chronological order and exposes shortcuts after opening a course", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    vi.spyOn(queue, "reviewQueue").mockResolvedValueOnce({
      rows: [{ assignmentId: "task2", title: "Prva predaja", count: 1, student: "s1" }], incomplete: false,
    });
    const earlier = { ...COURSE, id: "c2", name: "Drugi kolegij", assignments: [
      { ...COURSE.assignments[0]!, id: "task2", title: "Prva predaja", dueAt: "2099-01-03T11:00:00.000Z" },
    ] };
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseListCards, { courses: [COURSE, earlier] })));
    });
    const review = host.querySelector('section[aria-label="Na redu"] a');
    expect(review?.textContent).toContain("Pregled radova");
    expect(review?.getAttribute("href")).toBe("/aplikacija/nastavnik/brz-put?zadatak=task2&student=s1");
    const direct = host.querySelector('a[href$="/moji-kolegiji/c2"]');
    expect(direct?.textContent).toContain(earlier.name);
    expect(direct?.closest("details")).toBeNull();
    const deadlines = [...host.querySelectorAll('section[aria-label="Najbliži rokovi"] time')];
    expect(deadlines.map(node => node.closest("a")?.getAttribute("href"))).toEqual([
      "/aplikacija/nastavnik/brz-put?zadatak=task2", `/aplikacija/nastavnik/brz-put?zadatak=${A1}`,
    ]);
    const heading = host.querySelector<HTMLButtonElement>("section[data-appearance-card] > button[aria-expanded]")!;
    await act(async () => heading.click());
    expect(host.querySelector('a[href$="/c2/popis-studenata"]')).not.toBeNull();
    expect(host.querySelector('a[href$="/c2/zbirni-pregled"]')).not.toBeNull();
  });

  it("reads only the expanded course team and drops the previous count on reopening", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    teamReads.count = 0;
    const courses = [COURSE, { ...COURSE, id: "k2", name: "Drugi kolegij" }];
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseListCards, { courses })));
    });
    expect(teamReads.count).toBe(0);
    const heading = host.querySelector<HTMLButtonElement>("section[data-appearance-card] > button[aria-expanded]")!;
    await act(async () => heading.click());
    expect(teamReads.count).toBe(1);
    expect(host.textContent).toContain(`0 ${t.students.many}`);
    await act(async () => heading.click());
    expect(teamReads.count).toBe(1);
    role.value = "forbidden";
    await act(async () => heading.click());
    expect(teamReads.count).toBe(2);
    expect(host.textContent).not.toContain(`0 ${t.students.many}`);
  });

  it("offers the views with their counts from two courses and filters by them", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const quiet = { ...COURSE, id: "k2", name: "Ogledni mirni kolegij", assignments: [] };
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseListCards, { courses: [COURSE, quiet] })));
    });
    const views = host.querySelector(`[aria-label="${t.viewsLabel}"]`);
    expect(views?.textContent).toContain(t.viewAll);
    expect(views?.textContent).toContain(t.viewQuiet);
    const items = () => [...host.querySelectorAll(`ul[aria-label="${t.title}"] > li`)].length;
    expect(items()).toBe(2);
    // The counts follow the data: 2 courses, 1 with a deadline still to come, 1 without; read by name and drawn by value.
    const buttons = [...(views?.querySelectorAll("button") ?? [])];
    expect(buttons.map((b) => b.textContent)).toEqual([`${t.viewAll}, 2`, `${t.viewSoon}, 1`, `${t.viewQuiet}, 1`]);
    const drawn = buttons.map((b) => (b.querySelector('[aria-hidden="true"]') as HTMLElement).style.getPropertyValue("--calm-n"));
    expect(drawn).toEqual(["2", "1", "1"]);
    const bare = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(t.viewQuiet))!;
    await act(async () => bare.click());
    expect(items()).toBe(1);
    expect(host.textContent).toContain("Ogledni mirni kolegij");
  });
});

describe("courseViews", () => {
  it("counts courses with and without a deadline still to come", () => {
    const now = Date.parse("2026-12-13T10:00:00Z");
    const soon = { assignments: [{ dueAt: "2026-12-20T10:00:00Z" }] } as never;
    const past = { assignments: [{ dueAt: "2026-12-01T10:00:00Z" }] } as never;
    const { counts, matches } = courseViews([soon, past, { assignments: [] } as never], now);
    expect(counts).toEqual({ all: 3, soon: 1, quiet: 2 });
    expect(matches(soon, "quiet")).toBe(false);
    expect(matches(past, "quiet")).toBe(true);
  });
});