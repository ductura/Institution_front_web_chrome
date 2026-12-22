// @vitest-environment jsdom
// NF-A-OBAVIJEST-WEB: the page as it runs in the browser, over an in-memory port. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import AnnouncementsPage, { type Port } from "./AnnouncementsPage";
import type { Draft, SendOutcome } from "./announcements";
import { announcementMessages as t } from "./messages.hr";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const COURSE = "11111111-1111-4111-8111-111111111111";
const page = PAGES.find((p) => p.path === "/ustanova/obavijesti") as Page;
const SENT = { announcementId: "22222222-2222-4222-8222-222222222222", recipientCount: 12, emailSentCount: 3, createdAt: "2026-12-19T10:00:00.000Z" };
const course = { courseId: COURSE, name: "Ogledni seminar", students: 7, holder: null, team: [], groups: [] };

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

function port(over: Partial<Port> = {}): Port & { sends: Draft[] } {
  const sends: Draft[] = [];
  return {
    sends,
    send: async (draft) => { sends.push(draft); return { kind: "sent", sent: SENT } satisfies SendOutcome; },
    years: async () => ({ kind: "ok", value: ["2026/2027"] }),
    courses: async () => ({ kind: "ok", value: [course] as never }),
    ...over,
  };
}
async function show(role: "admin" | "teacher" | null, p: Port) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } }, createElement(AnnouncementsPage, { port: p })));
  });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const text = () => host!.textContent ?? "";
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement;
const field = (label: string) => [...document.querySelectorAll("label")].find((l) => l.textContent === label)!.control as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
async function set(label: string, value: string) {
  const el = field(label);
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
const click = (el: HTMLElement) => act(async () => { el.click(); });

describe("NF-A-OBAVIJEST-WEB page", () => {
  it("turns away anyone but the administrator and reads and sends nothing", async () => {
    for (const role of ["teacher", null] as const) {
      const p = port({ years: vi.fn(), courses: vi.fn() });
      await show(role, p);
      expect(text()).toContain(t.denied);
      expect(host!.querySelectorAll("button, input, select, textarea")).toHaveLength(0);
      expect(p.years).not.toHaveBeenCalled();
      act(() => root?.unmount()); host?.remove();
    }
  });

  it("starts empty: nothing sent yet, no course read, and no send without a title and a text", async () => {
    const p = port({ years: vi.fn(), courses: vi.fn() });
    await show("admin", p);
    expect(text()).toContain(t.sentEmpty);
    expect(text()).toContain(t.previewEmpty);
    expect(p.years).not.toHaveBeenCalled();
    expect(button(t.review).disabled).toBe(true);
  });

  it("main flow: write, see the preview without an invented count, confirm, and see the sent list", async () => {
    const p = port();
    await show("admin", p);
    await set(t.audienceLabel, "study_year");
    await set(t.studyYearLabel, "2");
    await set(t.titleLabel, "Ogledna obavijest");
    await set(t.bodyLabel, "Tekst za probu.");
    await click(button(t.review));
    expect(text()).toContain(t.previewCountUnknown);
    expect(text()).toContain(t.confirmTitle);
    expect(p.sends).toEqual([]);
    await click(button(t.confirmSend));
    await settle();
    expect(p.sends).toEqual([{ audience: { kind: "study_year", studyYear: 2 }, title: "Ogledna obavijest", body: "Tekst za probu." }]);
    expect(text()).toContain(t.sentCount(12));
    expect(text()).toContain(t.sentEmail(3));
    const row = [...host!.querySelectorAll("tbody tr")].map((tr) => tr.textContent ?? "");
    expect(row).toHaveLength(1);
    expect(row[0]).toContain("Ogledna obavijest");
    expect(row[0]).toContain(t.studyYearOption(2));
    expect((field(t.titleLabel) as HTMLInputElement).value).toBe("");
  });

  it("Cancel in the confirmation sends nothing", async () => {
    const p = port();
    await show("admin", p);
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    await click(button(t.cancel));
    expect(p.sends).toEqual([]);
  });

  it("a course notice reads the newest year's courses once, shows the list's student count and sends the course", async () => {
    const years = vi.fn(async () => ({ kind: "ok" as const, value: ["2026/2027", "2025/2026"] }));
    const courses = vi.fn(async () => ({ kind: "ok" as const, value: [course] as never }));
    const p = port({ years, courses });
    await show("admin", p);
    await set(t.audienceLabel, "course");
    await settle();
    expect(courses).toHaveBeenCalledTimes(1);
    expect(courses).toHaveBeenCalledWith("2026/2027");
    await set(t.courseLabel, COURSE);
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    expect(text()).toContain(t.previewCourseStudents(7));
    await click(button(t.confirmSend));
    await settle();
    expect(p.sends[0]!.audience).toEqual({ kind: "course", courseId: COURSE });
  });

  it("an error reading the courses says so and offers a new read that works", async () => {
    let fail = true;
    const p = port({ courses: async () => (fail ? { kind: "unavailable" } : { kind: "ok", value: [course] as never }) });
    await show("admin", p);
    await set(t.audienceLabel, "course");
    await settle();
    expect(text()).toContain(t.courseError);
    fail = false;
    await click(button(t.courseRetry));
    await settle();
    expect(text()).not.toContain(t.courseError);
    expect(field(t.courseLabel)).toBeDefined();
  });

  it("a refused send (403) is said plainly and the notice is not listed as sent", async () => {
    await show("admin", port({ send: async () => ({ kind: "denied" }) }));
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    await click(button(t.confirmSend));
    await settle();
    expect(text()).toContain(t.deniedAnswer);
    expect(text()).toContain(t.sentEmpty);
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(0);
  });

  it("an answer that does not prove the send says so, lists nothing and keeps the text for the administrator", async () => {
    await show("admin", port({ send: async () => ({ kind: "unknown" }) }));
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    await click(button(t.confirmSend));
    await settle();
    expect(text()).toContain(t.unknown);
    expect(host!.querySelectorAll("tbody tr")).toHaveLength(0);
    expect((field(t.titleLabel) as HTMLInputElement).value).toBe("Naslov");
  });

  it("an unknown number of e-mails is said as unknown, in the message and in the list, never as 0", async () => {
    await show("admin", port({ send: async () => ({ kind: "sent", sent: { ...SENT, emailSentCount: 0, emailCountUnknown: true } }) }));
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    await click(button(t.confirmSend));
    await settle();
    const cells = [...host!.querySelectorAll("tbody tr td, tbody tr th")].map((c) => c.textContent);
    expect(cells).toContain(t.emailUnknown);
    expect(cells).not.toContain("0");
    expect(text()).toContain(typeof t.sentEmailUnknown === "function" ? (t.sentEmailUnknown as (n: number) => string)(12) : t.sentEmailUnknown);
  });

  it("an expired session (401) replaces the form with the sign-in message", async () => {
    await show("admin", port({ send: async () => ({ kind: "signedOut" }) }));
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    await click(button(t.confirmSend));
    await settle();
    expect(text()).toContain(t.signedOut);
    expect(host!.querySelectorAll("textarea")).toHaveLength(0);
  });

  it.each([["signedOut", t.signedOutAfterUnknown], ["denied", t.deniedAfterUnknown], ["invalid", t.invalidAfterUnknown]] as const)("%s after an unproven answer keeps the notice and says both what to do and what is not known", async (kind, words) => {
    await show("admin", port({ send: async () => ({ kind, unconfirmed: true }) }));
    await set(t.titleLabel, "Naslov");
    await set(t.bodyLabel, "Tekst");
    await click(button(t.review));
    await click(button(t.confirmSend));
    await settle();
    expect(text()).toContain(words);
    expect((field(t.titleLabel) as HTMLInputElement).value).toBe("Naslov");
    expect((field(t.bodyLabel) as HTMLTextAreaElement).value).toBe("Tekst");
  });
});
