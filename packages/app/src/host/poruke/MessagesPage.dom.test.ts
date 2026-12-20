// @vitest-environment jsdom
// PORUKE-WEB: the conversations page mounted in jsdom with a test double for the client. Invented ids and texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/client/api", async (original) => ({ ...(await original<typeof import("@/client/api")>()), createApi: vi.fn(), goToSignIn: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
const { MessagesView } = await import("./MessagesPage");
const { porukeMessages: t } = await import("./messages.hr");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const ok = (body: unknown, status = 200): Answer => ({ ok: true, status, body });
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });

const ME = "00000000-0000-4000-8000-0000000000a1";
const ANA = "00000000-0000-4000-8000-0000000000a2";
const BORNA = "00000000-0000-4000-8000-0000000000a3";
const C1 = "00000000-0000-4000-8000-0000000000c1";
const C2 = "00000000-0000-4000-8000-0000000000c2";
const COURSE = "00000000-0000-4000-8000-0000000000d1";

const msg = (n: number, senderId: string, body: string, at: string) => ({ messageId: `00000000-0000-4000-8000-0000000000e${n}`, conversationId: C1, senderId, body, createdAt: at });
const DIRECT = { conversationId: C1, kind: "direct", title: null, createdBy: ANA, createdAt: "2026-12-14T09:00:00.000Z", memberIds: [ANA, ME], lastMessage: msg(1, ANA, "Dobar dan, imate li termin?", "2026-12-14T09:00:00.000Z"), unreadCount: 1 };
const GROUP = { conversationId: C2, kind: "group", title: "Dogovor oko termina", createdBy: ME, createdAt: "2026-12-13T09:00:00.000Z", memberIds: [ME, ANA, BORNA], lastMessage: null, unreadCount: 0 };
const LIST = { conversations: [DIRECT, GROUP], nextBefore: null };
const THREAD = { conversationId: C1, messages: [msg(2, ANA, "Drugi red.", "2026-12-14T09:01:00.000Z"), msg(1, ANA, "Dobar dan, imate li termin?", "2026-12-14T09:00:00.000Z")], nextBefore: null };
const COURSES = { courses: [{ id: COURSE, name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "prohibited", assignments: [] }] };
const STUDENTS = { students: [
  { studentId: ANA, givenName: "Ana", familyName: "Anić", groupName: "Grupa A", assignments: [] },
  { studentId: BORNA, givenName: "Borna", familyName: "Borić", groupName: "Grupa A", assignments: [] },
] };

function apiOf(routes: Record<string, (n: number, input: { params?: unknown; query?: unknown; body?: unknown }) => Answer>) {
  const calls: { id: string; input: { params?: unknown; query?: unknown; body?: unknown } }[] = [];
  const counts: Record<string, number> = {};
  const fn = vi.fn(async (id: string, input: { params?: unknown; query?: unknown; body?: unknown }) => {
    calls.push({ id, input });
    counts[id] = (counts[id] ?? 0) + 1;
    const route = routes[id];
    if (route === undefined) throw new Error(`unexpected ${id}`);
    return route(counts[id]!, input);
  });
  return { calls, call: fn as never };
}

const teacherRoutes = (extra: Record<string, (n: number, input: { body?: unknown }) => Answer> = {}) => ({
  "messages.conversations.get": () => ok(LIST),
  "messages.conversation-messages.get": () => ok(THREAD),
  "messages.read.post": () => ok(undefined, 204),
  "teacher.courses.get": () => ok(COURSES),
  "teacher.course-students.get": () => ok(STUDENTS),
  ...extra,
});

describe("MessagesView in the browser", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  const go = vi.fn();
  const signedOut = vi.fn();
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); go.mockClear(); signedOut.mockClear(); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const render = async (call: never, conversationId: string | null = null, role: "student" | "teacher" | "admin" | null = "teacher") => {
    await act(async () => { root?.render(h(MessagesView, { base: "/aplikacija", role, call, conversationId, go, onSignedOut: signedOut })); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  };
  const text = () => host.textContent ?? "";
  const button = (label: string) => [...host.querySelectorAll("button")].find((b) => (b.querySelector('[data-label="idle"]')?.textContent ?? b.textContent?.trim()) === label || b.getAttribute("aria-label") === label);
  const click = async (el: Element | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const type = async (el: HTMLTextAreaElement | HTMLInputElement, value: string) => {
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const press = async (el: Element, key: string, shiftKey = false) => {
    await act(async () => { el.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true })); });
  };
  const field = (label: string) => {
    const l = [...host.querySelectorAll("label")].find((x) => x.textContent === label);
    return host.querySelector<HTMLTextAreaElement | HTMLInputElement>(`#${CSS.escape(l?.htmlFor ?? "")}`)!;
  };

  it("lists the person's conversations with names the teacher's courses know, the unread count and a group's title", async () => {
    await render(apiOf(teacherRoutes()).call);
    const rows = [...host.querySelectorAll("li")].map((li) => li.textContent ?? "");
    expect(rows[0]).toContain("Ana Anić");
    expect(rows[0]).toContain(t.unread(1));
    expect(rows[1]).toContain("Dogovor oko termina");
    expect(rows[1]).toContain(t.group);
    expect(host.querySelector(`a[href="/aplikacija/poruke/${C1}"]`)).not.toBeNull();
    expect(text()).not.toContain(ANA);
  });

  it("a refused list is unavailable with a retry, never 'no conversations'", async () => {
    await render(apiOf(teacherRoutes({ "messages.conversations.get": () => fail(503, "unavailable") })).call);
    expect(text()).toContain(t.unavailable);
    expect(text()).not.toContain(t.empty);
    expect(button(t.retry)).toBeDefined();
  });

  it("opens a conversation oldest first and marks it read once", async () => {
    const api = apiOf(teacherRoutes());
    await render(api.call, C1);
    const log = host.querySelector('[role="log"]')!;
    expect(log.getAttribute("aria-label")).toBe(t.thread.label);
    const bodies = [...log.querySelectorAll("p")].map((p) => p.textContent);
    expect(bodies).toEqual(["Dobar dan, imate li termin?", "Drugi red."]);
    expect(api.calls.filter((c) => c.id === "messages.read.post")).toEqual([{ id: "messages.read.post", input: { params: { conversationId: C1 }, query: undefined, body: undefined } }]);
  });

  it("someone else's conversation says so and offers no field to write", async () => {
    await render(apiOf(teacherRoutes({ "messages.conversation-messages.get": () => fail(404, "not_found") })).call, C1);
    expect(text()).toContain(t.thread.notFound);
    expect(host.querySelector("textarea")).toBeNull();
  });

  it("Enter sends, Shift+Enter does not, and the sender becomes 'Vi'", async () => {
    const sent = msg(3, ME, "Može u srijedu.", "2026-12-14T09:02:00.000Z");
    const api = apiOf(teacherRoutes({ "messages.conversation-messages.post": () => ok({ message: sent }, 201) }));
    await render(api.call, C1);
    const area = field(t.compose.label) as HTMLTextAreaElement;
    await type(area, "Može u srijedu.");
    await press(area, "Enter", true);
    expect(api.calls.some((c) => c.id === "messages.conversation-messages.post")).toBe(false);
    await press(area, "Enter");
    expect(api.calls.filter((c) => c.id === "messages.conversation-messages.post").map((c) => c.input.body)).toEqual([{ body: "Može u srijedu." }]);
    expect(area.value).toBe("");
    expect(text()).toContain(t.compose.sent);
    const last = [...host.querySelectorAll('[role="log"] li')].at(-1)!;
    expect(last.textContent).toContain("Vi");
    expect(last.textContent).toContain("Može u srijedu.");
  });

  it("a blank text asks nothing; a refusal keeps the text and says why", async () => {
    const api = apiOf(teacherRoutes({ "messages.conversation-messages.post": () => fail(429, "too_many_attempts") }));
    await render(api.call, C1);
    const area = field(t.compose.label) as HTMLTextAreaElement;
    await type(area, "   ");
    await click(button(t.compose.send));
    expect(text()).toContain(t.compose.empty);
    expect(api.calls.some((c) => c.id === "messages.conversation-messages.post")).toBe(false);
    await type(area, "Još jednom.");
    await click(button(t.compose.send));
    expect(area.value).toBe("Još jednom.");
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.compose.tooMany);
  });

  it("a teacher starts a group conversation with a whole group of a course, named after it", async () => {
    const started = { conversation: { ...GROUP, conversationId: C2, title: "Ogledni kolegij · Grupa A" }, message: msg(4, ME, "Dobar dan svima.", "2026-12-14T10:00:00.000Z") };
    const api = apiOf(teacherRoutes({ "messages.conversations.post": () => ok(started, 201) }));
    await render(api.call);
    await click(button(t.start.open));
    const group = [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith("Ogledni kolegij · Grupa A"))!;
    await click(host.querySelector(`#${CSS.escape(group.htmlFor)}`)!);
    expect(text()).toContain(t.start.chosen(2));
    expect((field(t.start.titleLabel) as HTMLInputElement).value).toBe("Ogledni kolegij · Grupa A");
    await type(field(t.start.message), "Dobar dan svima.");
    await click(button(t.start.submit));
    const post = api.calls.find((c) => c.id === "messages.conversations.post")!;
    expect(post.input.body).toEqual({ participantIds: [ANA, BORNA], title: "Ogledni kolegij · Grupa A", body: "Dobar dan svima." });
    expect(go).toHaveBeenCalledWith(`/poruke/${C2}`);
  });

  it("no recipient asks nothing; Escape closes the form", async () => {
    const api = apiOf(teacherRoutes());
    await render(api.call);
    await click(button(t.start.open));
    await type(field(t.start.message), "Dobar dan.");
    await click(button(t.start.submit));
    expect(text()).toContain(t.start.noneChosen);
    expect(api.calls.some((c) => c.id === "messages.conversations.post")).toBe(false);
    await press(field(t.start.message), "Escape");
    expect(host.querySelector("#novi-razgovor")).toBeNull();
    expect(document.activeElement).toBe(button(t.start.open));
  });

  it("a student without mentor candidates (403) still picks from the members of their conversations, with no error", async () => {
    const api = apiOf({
      "messages.conversations.get": () => ok(LIST),
      "mentorship.student-mentor-candidates.get": () => fail(403, "forbidden"),
      "messages.conversations.post": () => fail(404, "not_found"),
    });
    await render(api.call, null, "student");
    await click(button(t.start.open));
    expect(text()).not.toContain(t.start.peopleUnavailable);
    const someone = [...host.querySelectorAll("label")].find((l) => l.textContent === "Sudionik 00a3")!;
    await click(host.querySelector(`#${CSS.escape(someone.htmlFor)}`)!);
    await type(field(t.start.message), "Dobar dan.");
    await click(button(t.start.submit));
    expect(api.calls.find((c) => c.id === "messages.conversations.post")?.input.body).toEqual({ participantIds: [BORNA], body: "Dobar dan." });
    // The same 404 covers an unknown account, one of another institution and one whose settings refuse the sender.
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.start.notFound);
    expect(t.start.notFound).toContain("ne možete pisati");
  });

  it("a signed-out answer leaves for sign-in", async () => {
    await render(apiOf(teacherRoutes({ "messages.conversations.get": () => fail(401, "unauthorized") })).call);
    expect(signedOut).toHaveBeenCalled();
  });
});
