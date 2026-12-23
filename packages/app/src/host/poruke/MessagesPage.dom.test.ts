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

const KEY = expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown;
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

const teacherRoutes = (extra: Record<string, (n: number, input: { query?: unknown; body?: unknown }) => Answer> = {}) => ({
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
    expect(api.calls.filter((c) => c.id === "messages.conversation-messages.post").map((c) => c.input.body)).toEqual([{ body: "Može u srijedu.", requestKey: KEY }]);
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
    const started = { conversation: { ...GROUP, conversationId: C2, title: "Ogledni kolegij, Grupa A" }, message: msg(4, ME, "Dobar dan svima.", "2026-12-14T10:00:00.000Z") };
    const api = apiOf(teacherRoutes({ "messages.conversations.post": () => ok(started, 201) }));
    await render(api.call);
    await click(button(t.start.open));
    const group = [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith("Ogledni kolegij, Grupa A"))!;
    await click(host.querySelector(`#${CSS.escape(group.htmlFor)}`)!);
    expect(text()).toContain(t.start.chosen(2));
    expect((field(t.start.titleLabel) as HTMLInputElement).value).toBe("Ogledni kolegij, Grupa A");
    await type(field(t.start.message), "Dobar dan svima.");
    await click(button(t.start.submit));
    const post = api.calls.find((c) => c.id === "messages.conversations.post")!;
    expect(post.input.body).toEqual({ participantIds: [ANA, BORNA], title: "Ogledni kolegij, Grupa A", body: "Dobar dan svima.", requestKey: KEY });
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
    expect(api.calls.find((c) => c.id === "messages.conversations.post")?.input.body).toEqual({ participantIds: [BORNA], body: "Dobar dan.", requestKey: KEY });
    // The same 404 covers an unknown account, one of another institution and one whose settings refuse the sender.
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.start.notFound);
    expect(t.start.notFound).toContain("ne možete pisati");
  });

  // A server that pages as the contract says: newest first, 50 a page, `before` an id of the caller's own list.
  const uid = (kind: string, n: number) => `00000000-0000-4000-8000-${kind}${String(n).padStart(8, "0")}`;
  const at = (n: number) => new Date(Date.UTC(2026, 11, 14, 9, 0, n)).toISOString();
  const text60 = (n: number) => ({ messageId: uid("eeee", n), conversationId: C1, senderId: ANA, body: `Poruka ${n}.`, createdAt: at(n) });
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const pageOf = <T>(newestFirst: readonly T[], idOf: (item: T) => string, query: unknown) => {
    const before = (query as { before?: string }).before;
    const start = before === undefined ? 0 : newestFirst.findIndex((item) => idOf(item) === before) + 1;
    const items = newestFirst.slice(start, start + 50);
    return { items, nextBefore: newestFirst.length > start + 50 ? idOf(items.at(-1)!) : null };
  };
  const threadServer = (stored: { messageId: string; createdAt: string }[]) => (_: number, input: { query?: unknown }) => {
    const { items, nextBefore } = pageOf([...stored].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), (m) => m.messageId, input.query);
    return ok({ conversationId: C1, messages: structuredClone(items), nextBefore });
  };
  const bodies = () => [...host.querySelectorAll('[role="log"] p')].map((p) => p.textContent);
  const checkbox = (label: string) => {
    const found = [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
    return host.querySelector(`#${CSS.escape(found?.htmlFor ?? "")}`)!;
  };
  const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const show = async (visible: boolean) => {
    Object.defineProperty(document, "hidden", { configurable: true, value: !visible });
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    await wait();
  };
  afterEach(() => { delete (document as { hidden?: boolean }).hidden; });

  it("60 messages that came while the tab was hidden are all shown before the conversation is marked read", async () => {
    const stored = range(1, 55).map(text60);
    let shownAtMark: number[] = [];
    const api = apiOf(teacherRoutes({
      "messages.conversation-messages.get": threadServer(stored),
      "messages.read.post": () => { shownAtMark = [...shownAtMark, bodies().length]; return ok(undefined, 204); },
    }));
    await render(api.call, C1);
    expect(bodies()).toEqual(range(6, 55).map((n) => `Poruka ${n}.`));
    await show(false);
    stored.push(...range(56, 115).map(text60));
    await show(true);
    expect(bodies()).toEqual(range(6, 115).map((n) => `Poruka ${n}.`));
    expect(shownAtMark).toEqual([50, 110]);
    await click(button(t.thread.older));
    expect(bodies()).toEqual(range(1, 115).map((n) => `Poruka ${n}.`));
    expect(button(t.thread.older)).toBeUndefined();
  });

  it("a message the person sends above 60 unread ones does not hide them", async () => {
    const stored: ReturnType<typeof text60>[] = range(1, 3).map(text60);
    const sent = { ...text60(64), senderId: ME, body: "Moj odgovor." };
    const shownAtMark: number[] = [];
    const api = apiOf(teacherRoutes({
      "messages.conversation-messages.get": threadServer(stored),
      "messages.conversation-messages.post": () => { stored.push(...range(4, 63).map(text60), sent); return ok({ message: sent }, 201); },
      "messages.read.post": () => { shownAtMark.push(bodies().length); return ok(undefined, 204); },
    }));
    await render(api.call, C1);
    const area = field(t.compose.label) as HTMLTextAreaElement;
    await type(area, "Moj odgovor.");
    await press(area, "Enter");
    await wait();
    expect(bodies()).toEqual([...range(1, 63).map((n) => `Poruka ${n}.`), "Moj odgovor."]);
    // The own message alone marks nothing: only the read that brought the ones below it does.
    expect(shownAtMark).toEqual([3, 64]);
  });

  it("a text written while a message is being sent stays; a text left as it was is cleared", async () => {
    const answers: ((a: Answer) => void)[] = [];
    const api = apiOf(teacherRoutes({ "messages.conversation-messages.post": () => new Promise<Answer>((resolve) => { answers.push(resolve); }) as unknown as Answer }));
    await render(api.call, C1);
    const area = field(t.compose.label) as HTMLTextAreaElement;
    await type(area, "Prva.");
    await press(area, "Enter");
    expect(area.readOnly).toBe(false);
    await type(area, "Druga koju pišem dok se šalje.");
    // Enter waits for the first answer: nothing is sent twice.
    await press(area, "Enter");
    expect(answers).toHaveLength(1);
    await act(async () => { answers[0]!(ok({ message: msg(3, ME, "Prva.", "2026-12-14T09:02:00.000Z") }, 201)); });
    expect(area.value).toBe("Druga koju pišem dok se šalje.");
    await press(area, "Enter");
    await act(async () => { answers[1]!(ok({ message: msg(4, ME, "Druga koju pišem dok se šalje.", "2026-12-14T09:03:00.000Z") }, 201)); });
    expect(area.value).toBe("");
    expect(api.calls.filter((c) => c.id === "messages.conversation-messages.post").map((c) => c.input.body)).toEqual([{ body: "Prva.", requestKey: KEY }, { body: "Druga koju pišem dok se šalje.", requestKey: KEY }]);
  });

  it("the first message and the title of a new conversation take no text while it is being started", async () => {
    let answer: (a: Answer) => void = () => {};
    const api = apiOf(teacherRoutes({ "messages.conversations.post": () => new Promise<Answer>((resolve) => { answer = resolve; }) as unknown as Answer }));
    await render(api.call);
    await click(button(t.start.open));
    await click(checkbox("Ana Anić"));
    await type(field(t.start.message), "Dobro jutro.");
    await click(button(t.start.submit));
    expect([field(t.start.message).readOnly, field(t.start.titleLabel).readOnly]).toEqual([true, true]);
    await act(async () => { answer(fail(503, "unavailable")); });
    expect([field(t.start.message).readOnly, field(t.start.titleLabel).readOnly]).toEqual([false, false]);
    expect(field(t.start.message).value).toBe("Dobro jutro.");
  });

  it("a form whose conversation is being started cannot be cancelled, and a refusal is said in it", async () => {
    let answer: (a: Answer) => void = () => {};
    const api = apiOf(teacherRoutes({ "messages.conversations.post": () => new Promise<Answer>((resolve) => { answer = resolve; }) as unknown as Answer }));
    await render(api.call);
    await click(button(t.start.open));
    await click(checkbox("Ana Anić"));
    await type(field(t.start.message), "Dobar dan.");
    await click(button(t.start.submit));
    await press(field(t.start.message), "Escape");
    await click(button(t.start.close));
    await click(button(t.start.open));
    expect((button(t.start.close) as HTMLButtonElement).disabled).toBe(true);
    expect(field(t.start.message).value).toBe("Dobar dan.");
    await act(async () => { answer(fail(404, "not_found")); });
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.start.notFound);
    await press(field(t.start.message), "Escape");
    expect(host.querySelector("#novi-razgovor")).toBeNull();
  });

  it("older messages or conversations that cannot be read are said, until a retry reads them", async () => {
    const stored = range(1, 55).map(text60);
    const serve = threadServer(stored);
    let broken = true;
    const older = (input: { query?: unknown }) => broken && (input.query as { before?: string }).before !== undefined;
    const lines = range(1, 55).map((n) => ({ ...GROUP, conversationId: uid("cccc", n), title: `Razgovor ${n}` }));
    const api = apiOf(teacherRoutes({
      "messages.conversations.get": (_, input: { query?: unknown }) => {
        if (older(input)) return fail(503, "unavailable");
        const { items, nextBefore } = pageOf(lines, (c) => c.conversationId, input.query);
        return ok({ conversations: structuredClone(items), nextBefore });
      },
      "messages.conversation-messages.get": (n, input: { query?: unknown }) => (older(input) ? fail(503, "unavailable") : serve(n, input)),
    }));
    await render(api.call, C1);
    const alerts = () => [...host.querySelectorAll('[role="alert"]')].map((p) => p.textContent);
    expect(alerts()).toEqual([]);
    await click(button(t.more));
    await click(button(t.thread.older));
    expect(alerts()).toEqual([t.moreFailed, t.thread.olderFailed]);
    broken = false;
    await click(button(t.more));
    await click(button(t.thread.older));
    expect(alerts()).toEqual([]);
    expect(bodies()).toHaveLength(55);
  });

  it("a group of one student proposes no title, so the pair's own conversation is used", async () => {
    const api = apiOf(teacherRoutes({
      "teacher.course-students.get": () => ok({ students: [STUDENTS.students[0]] }),
      "messages.conversations.post": () => fail(404, "not_found"),
    }));
    await render(api.call);
    await click(button(t.start.open));
    await click(checkbox("Ogledni kolegij, Grupa A"));
    expect(field(t.start.titleLabel).value).toBe("");
    await type(field(t.start.message), "Dobar dan.");
    await click(button(t.start.submit));
    expect(api.calls.find((c) => c.id === "messages.conversations.post")?.input.body).toEqual({ participantIds: [ANA], body: "Dobar dan.", requestKey: KEY });
  });

  it("after a sent message a quiet thread is read again at once", async () => {
    const api = apiOf(teacherRoutes({ "messages.conversation-messages.post": () => ok({ message: msg(3, ME, "Može.", "2026-12-14T09:02:00.000Z") }, 201) }));
    await render(api.call, C1);
    const reads = () => api.calls.filter((c) => c.id === "messages.conversation-messages.get").length;
    const before = reads();
    const area = field(t.compose.label) as HTMLTextAreaElement;
    await type(area, "Može.");
    await press(area, "Enter");
    await wait();
    expect(reads()).toBe(before + 1);
  });

  it("each absent member has one line, whatever the number of their notices", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const away = (n: number, userId: string, day: number) => ({ messageId: uid("eeee", n), userId, note: "Odsutnost.", endsAt: `2099-01-${day}T09:00:00.000Z`, createdAt: at(n) });
    const api = apiOf(teacherRoutes({ "messages.conversation-messages.get": () => ok({ ...THREAD, awayNotices: [away(1, ANA, 10), away(1, BORNA, 11), away(2, ANA, 12)] }) }));
    await render(api.call, C1);
    const lines = [...host.querySelectorAll("p.note")].map((p) => p.textContent ?? "").filter((line) => line.includes("2099"));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain("Ana Anić");
    expect(lines[0]).toMatch(/12\. 0?1\. 2099\./);
    expect(lines[1]).toContain("Borna Borić");
    expect(errors.mock.calls.filter((c) => String(c[0]).includes("same key"))).toEqual([]);
    errors.mockRestore();
  });

  it("a group's name leaves the title with the group, but a title the person wrote stays", async () => {
    const api = apiOf(teacherRoutes({ "messages.conversations.post": () => fail(404, "not_found") }));
    await render(api.call);
    await click(button(t.start.open));
    const title = () => field(t.start.titleLabel).value;
    await click(checkbox("Ogledni kolegij, Grupa A"));
    expect(title()).toBe("Ogledni kolegij, Grupa A");
    await click(checkbox("Ogledni kolegij, Grupa A"));
    expect(title()).toBe("");
    // The same with one member taken out: one recipient is the pair's own conversation, without a title.
    await click(checkbox("Ogledni kolegij, Grupa A"));
    await click(checkbox("Borna Borić"));
    expect(title()).toBe("");
    await type(field(t.start.message), "Dobar dan.");
    await click(button(t.start.submit));
    expect(api.calls.find((c) => c.id === "messages.conversations.post")?.input.body).toEqual({ participantIds: [ANA], body: "Dobar dan.", requestKey: KEY });
    await type(field(t.start.titleLabel), "Konzultacije");
    await click(checkbox("Ogledni kolegij, Grupa A"));
    await click(checkbox("Ogledni kolegij, Grupa A"));
    expect(title()).toBe("Konzultacije");
  });

  it("when the pages between cannot be read, the thread starts again from the newest and 'older' fills the rest", async () => {
    const stored = range(1, 55).map(text60);
    const serve = threadServer(stored);
    let broken = false;
    const api = apiOf(teacherRoutes({ "messages.conversation-messages.get": (n, input: { query?: unknown }) => (broken && (input.query as { before?: string }).before !== undefined ? fail(503, "unavailable") : serve(n, input)) }));
    await render(api.call, C1);
    await show(false);
    stored.push(...range(56, 115).map(text60));
    broken = true;
    await show(true);
    expect(bodies()).toEqual(range(66, 115).map((n) => `Poruka ${n}.`));
    broken = false;
    await click(button(t.thread.older));
    await click(button(t.thread.older));
    expect(bodies()).toEqual(range(1, 115).map((n) => `Poruka ${n}.`));
  });

  it("60 newly active conversations leave no gap in the list, even when a known one is among them", async () => {
    const line = (n: number, active = n) => ({ ...GROUP, conversationId: uid("cccc", n), title: `Razgovor ${n}`, lastMessage: { ...text60(active), conversationId: uid("cccc", n) } });
    let stored = range(1, 55).map((n) => line(n));
    const api = apiOf(teacherRoutes({ "messages.conversations.get": (_, input: { query?: unknown }) => {
      const { items, nextBefore } = pageOf([...stored].sort((a, b) => b.lastMessage.createdAt.localeCompare(a.lastMessage.createdAt)), (c) => c.conversationId, input.query);
      return ok({ conversations: structuredClone(items), nextBefore });
    } }));
    await render(api.call);
    const titles = () => [...host.querySelectorAll("li a")].map((a) => a.textContent);
    expect(titles()).toHaveLength(50);
    await show(false);
    stored = [...stored.filter((c) => c.title !== "Razgovor 55"), ...range(56, 115).map((n) => line(n)), line(55, 116)];
    await show(true);
    expect(titles()).toEqual([55, ...range(56, 115).reverse(), ...range(6, 54).reverse()].map((n) => `Razgovor ${n}`));
    await click(button(t.more));
    expect(titles()).toHaveLength(115);
    expect(button(t.more)).toBeUndefined();
  });

  it("a conversation opened in a hidden tab is marked read once the tab is visible", async () => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    const api = apiOf(teacherRoutes());
    await render(api.call, C1);
    expect(bodies()).toHaveLength(2);
    const marks = () => api.calls.filter((c) => c.id === "messages.read.post").length;
    expect(marks()).toBe(0);
    await show(true);
    expect(marks()).toBe(1);
    await show(false);
    await show(true);
    expect(marks()).toBe(1);
  });

  it("back in a visible tab, a newer list does not mark the thread read before the thread itself has answered", async () => {
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    let broken = false;
    const api = apiOf(teacherRoutes({
      "messages.conversations.get": () => ok(structuredClone(LIST)),
      "messages.conversation-messages.get": () => (broken ? fail(503, "unavailable") : ok(structuredClone(THREAD))),
    }));
    await render(api.call, C1);
    const marks = () => api.calls.filter((c) => c.id === "messages.read.post").length;
    broken = true;
    await show(true);
    expect(marks()).toBe(0);
    broken = false;
    await show(false);
    await show(true);
    expect(marks()).toBe(1);
  });

  it("a signed-out answer leaves for sign-in", async () => {
    await render(apiOf(teacherRoutes({ "messages.conversations.get": () => fail(401, "unauthorized") })).call);
    expect(signedOut).toHaveBeenCalled();
  });

  it("signed out after a lost answer: keeps the text and its key, says both things and does not leave, also when a refresh meets the 401", async () => {
    const answers = [fail(503, "unavailable"), fail(401, "unauthorized"), fail(401, "unauthorized")];
    let expired = false;
    const api = apiOf(teacherRoutes({
      "messages.conversations.get": () => (expired ? fail(401, "unauthorized") : ok(structuredClone(LIST))),
      "messages.conversation-messages.post": () => { const next = answers.shift()!; expired = answers.length < 2; return next; },
    }));
    await render(api.call, C1);
    const area = field(t.compose.label) as HTMLTextAreaElement;
    await type(area, "Izgubljen, pa odjavljen.");
    await click(button(t.compose.send));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.compose.unknown);
    await click(button(t.compose.send));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.compose.signedOutAfterUnknown);
    expect(area.value).toBe("Izgubljen, pa odjavljen.");
    const link = [...host.querySelectorAll("a")].find((a) => a.textContent === t.compose.signInNewTab)!;
    expect(link.target).toBe("_blank");
    await show(false);
    await show(true);
    expect(signedOut).not.toHaveBeenCalled();
    await click(button(t.compose.send));
    const keys = api.calls.filter((c) => c.id === "messages.conversation-messages.post").map((c) => (c.input.body as { requestKey: string }).requestKey);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
    expect(signedOut).not.toHaveBeenCalled();
  });

  it("a 403 after a lost answer does not say that the message was not sent", async () => {
    const answers = [fail(503, "unavailable"), fail(403, "forbidden")];
    await render(apiOf(teacherRoutes({ "messages.conversation-messages.post": () => answers.shift()! })).call, C1);
    await type(field(t.compose.label) as HTMLTextAreaElement, "Izgubljen, pa odbijen.");
    await click(button(t.compose.send));
    await click(button(t.compose.send));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.compose.refusedAfterUnknown);
  });

  it("a first 401 on a send leaves for sign-in as before", async () => {
    await render(apiOf(teacherRoutes({ "messages.conversation-messages.post": () => fail(401, "unauthorized") })).call, C1);
    await type(field(t.compose.label) as HTMLTextAreaElement, "Prvi pokušaj, odjavljen.");
    await click(button(t.compose.send));
    expect(signedOut).toHaveBeenCalled();
  });

  it.each([[404, "not_found", t.compose.notFoundAfterUnknown], [422, "invalid_input", t.compose.invalidAfterUnknown]])("a %i after a lost answer keeps the text and says that the outcome is not known", async (status, code, words) => {
    const answers = [fail(503, "unavailable"), fail(status, code)];
    const text = `Izgubljen, pa ${status}.`;
    await render(apiOf(teacherRoutes({ "messages.conversation-messages.post": () => answers.shift()! })).call, C1);
    await type(field(t.compose.label) as HTMLTextAreaElement, text);
    await click(button(t.compose.send));
    await click(button(t.compose.send));
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(words);
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe(text);
  });

  /** A conversation kept by a server that stores one message for each key; `lose` loses the next answer. */
  const conversation = () => {
    const stored: ReturnType<typeof msg>[] = [];
    const byKey = new Map<string, ReturnType<typeof msg>>();
    const state = { lose: null as "after" | "before" | null, read: null as null | ((answer: () => Answer) => Answer | Promise<Answer>) };
    const serve = threadServer(stored);
    const routes = teacherRoutes({
      "messages.conversation-messages.get": (n, input) => (state.read ? state.read(() => serve(n, input) as Answer) as Answer : serve(n, input)),
      "messages.conversation-messages.post": (_, input) => {
        const { body, requestKey } = input.body as { body: string; requestKey: string };
        const lost = state.lose;
        state.lose = null;
        if (lost === "before") return fail(503, "unavailable");
        const message = byKey.get(requestKey) ?? msg(stored.length + 1, ME, body, `2026-12-14T10:00:0${stored.length + 1}.000Z`);
        if (!byKey.has(requestKey)) { byKey.set(requestKey, message); stored.push(message); }
        return lost === "after" ? fail(503, "unavailable") : ok({ message }, 201);
      },
    });
    const send = async (text: string) => {
      await type(field(t.compose.label) as HTMLTextAreaElement, text);
      await click(button(t.compose.send));
      await wait();
    };
    return { stored, state, send, call: apiOf(routes).call, texts: () => stored.map((m) => m.body) };
  };

  it("a lost \"Da\" is read again and shown, so a \"Da\" written later is a message of its own", async () => {
    const c = conversation();
    await render(c.call, C1);
    c.state.lose = "after";
    await c.send("Da");
    expect(bodies()).toEqual(["Da"]);
    await c.send("Vidimo se u utorak.");
    await c.send("Hvala.");
    await c.send("Da");
    expect(c.texts()).toEqual(["Da", "Vidimo se u utorak.", "Hvala.", "Da"]);
    expect(bodies()).toHaveLength(4);
  });

  it("once the thread shows the message whose answer was lost, the field is empty and it is said to be sent; a second press writes nothing", async () => {
    const c = conversation();
    await render(c.call, C1);
    await c.send("Dobar dan.");
    c.state.lose = "after";
    await c.send("Da");
    expect(bodies()).toEqual(["Dobar dan.", "Da"]);
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).toContain(t.compose.sent);
    await click(button(t.compose.send));
    await wait();
    expect(c.texts()).toEqual(["Dobar dan.", "Da"]);
  });

  it("while the page does not know which messages are the person's own, a second press repeats the lost message and does not write it again", async () => {
    const c = conversation();
    await render(c.call, C1);
    c.state.lose = "after";
    await c.send("Da");
    expect(bodies()).toEqual(["Da"]);
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("Da");
    await click(button(t.compose.send));
    await wait();
    expect(c.texts()).toEqual(["Da"]);
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("");
    expect(host.textContent).toContain(t.compose.sent);
    await c.send("Da");
    expect(c.texts()).toEqual(["Da", "Da"]);
  });

  it("a text changed before the thread shows the lost message stays, and is sent as a message of its own", async () => {
    const c = conversation();
    await render(c.call, C1);
    await c.send("Dobar dan.");
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    c.state.lose = "after";
    c.state.read = async (answer) => { await held; return answer(); };
    await type(field(t.compose.label) as HTMLTextAreaElement, "Da");
    await click(button(t.compose.send));
    await type(field(t.compose.label) as HTMLTextAreaElement, "Da, dolazim.");
    c.state.read = null;
    await act(async () => { release(); });
    await wait();
    expect(bodies()).toEqual(["Dobar dan.", "Da"]);
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("Da, dolazim.");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await click(button(t.compose.send));
    await wait();
    expect(c.texts()).toEqual(["Dobar dan.", "Da", "Da, dolazim."]);
  });

  it("the same message as an earlier one, with its answer lost, is written once more and only once", async () => {
    const c = conversation();
    await render(c.call, C1);
    await c.send("Da");
    c.state.lose = "after";
    await c.send("Da");
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("");
    await click(button(t.compose.send));
    await wait();
    expect(c.texts()).toEqual(["Da", "Da"]);
  });

  it.each([
    ["fails", () => fail(503, "unavailable")],
    ["never ends", () => new Promise<Answer>(() => {})],
  ] as const)("when the read after a lost answer %s the text stays, sending is free and the message is written once", async (_, read) => {
    const c = conversation();
    await render(c.call, C1);
    c.state.lose = "after";
    c.state.read = read;
    await c.send("Jesam li na popisu?");
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("Jesam li na popisu?");
    expect((button(t.compose.send) as HTMLButtonElement).disabled).toBe(false);
    await click(button(t.compose.send));
    await wait();
    expect((field(t.compose.label) as HTMLTextAreaElement).value).toBe("");
    expect(c.texts()).toEqual(["Jesam li na popisu?"]);
  });
});
