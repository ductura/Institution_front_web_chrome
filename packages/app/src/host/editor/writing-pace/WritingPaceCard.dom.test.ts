// @vitest-environment jsdom
// WEB-TEMPO-PISANJA: the card mounted in jsdom with a test double for the client. Invented numbers only.
import { act, createElement as h, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { writingPaceHr as t } from "./messages.hr";

const signIn = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => vi.fn());
const team = vi.hoisted(() => vi.fn());
const liveWords = vi.hoisted(() => vi.fn<() => number | null>(() => null));
vi.mock("@/client/api", () => ({ createApi: () => (route: string, ...rest: unknown[]) => (route === "student.work-team.get" ? team(route, ...rest) : api(route, ...rest)), goToSignIn: signIn }));
// The editor's own (schema-aware) word count, the status bar's; the footer line must read exactly this.
const signedOut = vi.hoisted(() => vi.fn<() => boolean>(() => false));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalWordsIfAny: () => liveWords(), useLocalSignedOutIfAny: () => signedOut() }));
const { WritingPaceCard } = await import("./WritingPaceCard");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const A = "11111111-1111-4111-8111-111111111111";
const BODY = {
  scope: { wordMin: 1000, wordMax: 2000 }, dueAt: "2026-12-20T10:00:00.000Z", deadlineDay: "2026-12-20", today: "2026-12-13", wordsNow: 300,
  pace: { status: "planned", wordsPerDay: 100, remainingWords: 700, daysLeft: 7 },
  history: [{ day: "2026-12-12", words: 250, change: 50 }, { day: "2026-12-13", words: 300, change: 50 }],
};

let host: HTMLElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); api.mockReset(); team.mockReset(); team.mockResolvedValue({ ok: true, status: 200, body: { state: "disabled" } }); signIn.mockReset(); liveWords.mockReset(); liveWords.mockReturnValue(null); signedOut.mockReset(); signedOut.mockReturnValue(false); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const mount = async () => { await act(async () => { root.render(h(WritingPaceCard, { assignmentId: A, here: "/student/radni-prostor/x" })); }); };

describe("WritingPaceCard", () => {
  it("shows the goal, the words now, the deadline and the pace, with no mark", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await mount();
    expect(host.querySelector("[data-testid=pace-line]")?.textContent).toContain("Na putu za rok");
    expect(host.querySelector("[data-testid=pace-goal]")?.textContent).toBe("Cilj: 1 000 do 2 000 riječi");
    expect(host.querySelector("[data-testid=pace-now]")?.textContent).toBe("Sada: 300 riječi");
    expect(host.querySelector("[data-testid=pace-due]")?.textContent).toBe("Rok: 20. 12. 2026.");
    expect(host.querySelectorAll("[data-testid=pace-history] li")).toHaveLength(2);
    expect(host.textContent).not.toMatch(/ocjen|bodov|%/i);
  });
  const MEMBER = { state: "member", team: { teamId: A, members: [{ givenName: "Ana", familyName: "Primjer" }] } };
  it.each([
    ["no teams", { state: "disabled" }, t.own],
    ["not in a team yet", { state: "none", formation: "teacher_assigned", openTeams: [], documentMode: "shared_document" }, t.own],
    ["a team with separate parts", { ...MEMBER, documentMode: "separate_parts" }, t.own],
    ["a team with one shared work", { ...MEMBER, documentMode: "shared_document" }, t.shared],
  ])("says who sees the figures: %s", async (_name, body, text) => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    team.mockResolvedValue({ ok: true, status: 200, body });
    await mount();
    expect(host.querySelector("[data-testid=pace-readers]")?.textContent).toBe(text);
    expect(team).toHaveBeenCalledWith("student.work-team.get", expect.objectContaining({ params: { assignmentId: A } }));
  });
  it.each([[503, "unavailable"], [404, "not_found"]])("an unread team (%i) is not taken for an own work", async (status, code) => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    team.mockResolvedValue({ ok: false, status, code });
    await mount();
    expect(host.querySelector("[data-testid=pace-readers]")?.textContent).toBe(t.either);
  });
  it("no sentence claims that only the student sees the figures", () => {
    for (const text of [t.own, t.shared, t.either]) { expect(text).toContain("nastavnik"); expect(text).not.toMatch(/samo vi/i); }
    for (const text of [t.shared, t.either]) expect(text).toMatch(/članovi tima/);
  });
  it("the card counts the editor's live words (same source as the footer), not the stored count", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    liveWords.mockReturnValue(640);
    await mount();
    expect(host.querySelector("[data-testid=pace-now]")?.textContent).toBe(t.wordsNow(640));
    expect(host.querySelector("[data-testid=pace-now]")?.textContent).not.toContain("300");
  });
  it("hides the writing history when the editor session ends, and keeps no read", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await mount();
    expect(host.querySelector("[data-testid=pace-history]")).not.toBeNull();
    signedOut.mockReturnValue(true);
    await mount();
    expect(host.querySelector("[data-testid=pace-history]")).toBeNull();
    expect(host.textContent).toBe("");
    await mount(); // no pending read can bring it back
    expect(host.querySelector("[data-testid=pace-history]")).toBeNull();
  });
  it("after the deadline it says how many words are missing", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: { ...BODY, pace: { status: "deadline_passed", remainingWords: 700 } } });
    await mount();
    expect(host.querySelector("[data-testid=pace-line]")?.textContent).toBe(t.late(700));
  });
  it("unavailable has a retry that reads again; not found and forbidden are statements, not an error", async () => {
    api.mockResolvedValueOnce({ ok: false, status: 503, code: "unavailable" });
    await mount();
    expect(host.querySelector("[data-testid=pace-state] [role=alert]")?.textContent).toBe(t.unavailable);
    api.mockResolvedValueOnce({ ok: true, status: 200, body: BODY });
    await act(async () => { (host.querySelector("[data-testid=pace-state] button, [data-testid=pace-state] a") as HTMLElement).click(); });
    expect(api).toHaveBeenCalledTimes(2);
    expect(host.querySelector("[data-testid=pace-line]")).not.toBeNull();
  });
  it("two cards share one read, and a retry in one reads again for both, which then show the pace", async () => {
    api.mockResolvedValue({ ok: false, status: 503, code: "unavailable" });
    await act(async () => { root.render(h(Fragment, null, h(WritingPaceCard, { assignmentId: A, here: "/x" }), h(WritingPaceCard, { assignmentId: A, here: "/x" }))); });
    expect(api).toHaveBeenCalledTimes(2);
    expect(host.querySelector("[data-testid=pace-line]")).toBeNull();
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    await act(async () => { (host.querySelector("[data-testid=pace-state] button, [data-testid=pace-state] a") as HTMLElement).click(); });
    expect(api).toHaveBeenCalledTimes(4);
    expect(host.querySelectorAll("[data-testid=pace-line]")).toHaveLength(2);
    for (const line of host.querySelectorAll("[data-testid=pace-line]")) expect(line.textContent).toContain("Na putu za rok");
  });
  it("the pace state follows the editor's own word count, not the stored one", async () => {
    api.mockResolvedValue({ ok: true, status: 200, body: BODY });
    liveWords.mockReturnValue(1200);
    await mount();
    expect(host.querySelector("[data-testid=pace-line]")?.getAttribute("data-pace-state")).toBe("reached");
    liveWords.mockReturnValue(400);
    await mount();
    expect(host.querySelector("[data-testid=pace-line]")?.getAttribute("data-pace-state")).toBe("planned");
  });
  it.each([[404, "not_found", t.gone], [403, "forbidden", t.forbidden]])("%i shows its own sentence", async (status, code, text) => {
    api.mockResolvedValue({ ok: false, status, code });
    await mount();
    expect(host.querySelector("[data-testid=pace-state]")?.textContent).toBe(text);
  });
  it("a signed-out answer goes to sign-in", async () => {
    api.mockResolvedValue({ ok: false, status: 401, code: "unauthorized" });
    await mount();
    expect(signIn).toHaveBeenCalledWith("/student/radni-prostor/x");
  });
});
