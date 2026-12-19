// PORUKE-WEB (poruke-u-obavijestima): conversations in the notifications, over a fake institution server (page.route).
// The bell shows a new message and leads to its conversation; reading marks it read; a reply goes with the keyboard and
// shows only after the server's 201. A teacher starts a group conversation with a group of a course. A conversation
// that is not the person's is "not found". axe finds nothing at 390 and 1280 px. Invented people and text only.
import AxeBuilder from "@axe-core/playwright";

import { BLOCKING, settle, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page, type Route } from "./fixtures/test";

const ME = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c01";
const TEACHER = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c02";
const S1 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c11";
const S2 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c12";
const S3 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c13";
const C1 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3cc1";
const C2 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3cc2";
const C3 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3cc3";
const OTHER = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3cff";
const COURSE = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3d01";
const M1 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3e01";
const M2 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3e02";
const M3 = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3e03";
const BELL_LINE = "5a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3f01";
const COURSE_NAME = "Ogledni kolegij";

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const message = (messageId: string, conversationId: string, senderId: string, body: string, createdAt: string) => ({ messageId, conversationId, senderId, body, createdAt });
const conversation = (conversationId: string, memberIds: string[], last: ReturnType<typeof message> | null, unreadCount: number, title: string | null = null) => ({
  conversationId, kind: memberIds.length > 2 || title !== null ? "group" : "direct", title, createdBy: memberIds[0], createdAt: "2026-12-10T08:00:00.000Z",
  memberIds, lastMessage: last, unreadCount,
});
const me = (role: "student" | "teacher") => ({
  roles: [role], institution: { slug: "izmisljeni-fakultet", displayName: "Ogledni fakultet" }, displayName: null, journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
});
const pathOf = (route: Route) => new URL(route.request().url()).pathname;
const empty = { notifications: [], nextBefore: null };

async function axe(page: Page) {
  await settle(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/** The bell's other inboxes are empty; the messages inbox holds what the spec gives. */
async function bell(page: Page, lines: unknown[]) {
  await page.route("**/api/v1/notifications", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/questionnaires", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/mentorship-opened", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/course-announcements", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/retention-warnings", (route) => route.fulfill(json(empty)));
  await page.route("**/api/v1/notifications/muted-kinds/all", (route) => route.fulfill(json({ kinds: [] })));
  await page.route("**/api/v1/notifications/conversation-messages", (route) => route.fulfill(json({ notifications: lines, nextBefore: null })));
}

type Server = { reads: string[]; posts: { path: string; body: unknown }[]; messages: Map<string, ReturnType<typeof message>[]>; conversations: ReturnType<typeof conversation>[]; postStatus: number };

/** The conversation routes of PORUKE-SRV: a member reads and writes, anyone else gets 404. */
async function conversations(page: Page, server: Server) {
  await page.route((url) => url.pathname === "/api/v1/conversations", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { participantIds: string[]; title?: string | null; body: string };
      server.posts.push({ path: pathOf(route), body });
      if (server.postStatus !== 201) return route.fulfill(json({ error: "x", code: "unavailable" }, server.postStatus));
      const first = message(M3, C3, ME, body.body, "2026-12-19T10:00:00.000Z");
      const made = conversation(C3, [ME, ...body.participantIds], first, 0, body.title ?? null);
      server.conversations.unshift(made);
      server.messages.set(C3, [first]);
      return route.fulfill(json({ conversation: made, message: first }, 201));
    }
    return route.fulfill(json({ conversations: server.conversations, nextBefore: null }));
  });
  await page.route((url) => /^\/api\/v1\/conversations\/[^/]+\/(messages|read)$/.test(url.pathname), async (route) => {
    const [, , , , id, what] = pathOf(route).split("/");
    const known = server.messages.get(id ?? "");
    if (known === undefined) return route.fulfill(json({ error: "not found", code: "not_found" }, 404));
    if (what === "read") {
      server.reads.push(id ?? "");
      return route.fulfill({ status: 204, body: "" });
    }
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { body: string };
      server.posts.push({ path: pathOf(route), body });
      if (server.postStatus !== 201) return route.fulfill(json({ error: "x", code: "unavailable" }, server.postStatus));
      const made = message(M2, id ?? "", ME, body.body, "2026-12-19T09:30:00.000Z");
      known.unshift(made);
      return route.fulfill(json({ message: made }, 201));
    }
    return route.fulfill(json({ conversationId: id, messages: known, nextBefore: null }));
  });
}

async function student(page: Page): Promise<Server> {
  const first = message(M1, C1, TEACHER, "Dobar dan, pogledajte komentar uz drugo poglavlje.", "2026-12-19T09:00:00.000Z");
  const server: Server = {
    reads: [], posts: [], postStatus: 201,
    messages: new Map([[C1, [first]], [C2, []]]),
    conversations: [conversation(C1, [TEACHER, ME], first, 1), conversation(C2, [TEACHER, ME, S2], null, 0, `${COURSE_NAME} · Grupa A`)],
  };
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me("student"))));
  await page.route("**/api/v1/student/mentor-candidates", (route) => route.fulfill(json({ candidates: [
    { teacherId: TEACHER, name: { givenName: "Iva", familyName: "Primjerić" }, department: "Katedra za ogledne studije", openSlots: null, topics: [] },
  ] })));
  await bell(page, [{
    id: BELL_LINE, kind: "conversation_message", targetId: C1, conversationId: C1, messageId: M1,
    createdAt: new Date().toISOString().replace(/\.\d+Z$/, ".000Z"), readAt: null, archivedAt: null, snoozedUntil: null,
  }]);
  await conversations(page, server);
  return server;
}

async function teacher(page: Page): Promise<Server> {
  const server: Server = { reads: [], posts: [], postStatus: 201, messages: new Map(), conversations: [] };
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me("teacher"))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [{ id: COURSE, name: COURSE_NAME, academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [] }] })));
  await page.route(`**/api/v1/teacher/courses/${COURSE}/students`, (route) => route.fulfill(json({ students: [
    { studentId: S1, givenName: "Ana", familyName: "Šarić", groupName: "Grupa A", assignments: [] },
    { studentId: S2, givenName: "Marko", familyName: "Oglednić", groupName: "Grupa A", assignments: [] },
    { studentId: S3, givenName: "Petra", familyName: "Izmišljena", groupName: "Grupa B", assignments: [] },
  ] })));
  await page.route("**/api/v1/notifications/work-events", (route) => route.fulfill(json(empty)));
  await bell(page, []);
  await conversations(page, server);
  return server;
}

test("student: the bell shows the new message, the line opens the conversation, reading marks it read, Enter sends the reply", async ({ page }) => {
  const server = await student(page);
  await page.goto("/aplikacija/poruke");
  await expect(page.getByRole("link", { name: "Iva Primjerić" })).toBeVisible();
  await expect(page.getByText("1 nepročitana")).toBeVisible();
  expect(await axe(page)).toEqual([]);

  await page.getByRole("button", { name: "Obavijesti, nepročitanih: 1" }).click();
  const line = page.getByRole("link", { name: /Nova poruka u razgovoru/ });
  await expect(line).toHaveAttribute("href", `/aplikacija/poruke/${C1}`);
  await line.click();
  await expect(page).toHaveURL(new RegExp(`/aplikacija/poruke/${C1}$`));

  const log = page.getByRole("log", { name: "Poruke razgovora" });
  await expect(log).toContainText("Dobar dan, pogledajte komentar uz drugo poglavlje.");
  await expect(log).toContainText("Iva Primjerić");
  await expect.poll(() => server.reads).toContain(C1);
  expect(await axe(page)).toEqual([]);

  // Keyboard only: the field takes the text, Shift+Enter is a new line, Enter sends.
  const field = page.getByLabel("Vaša poruka", { exact: true });
  await field.focus();
  await page.keyboard.type("Hvala,");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("pogledat ću danas.");
  expect(server.posts).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Poruka je poslana.")).toBeVisible();
  expect(server.posts).toEqual([{ path: `/api/v1/conversations/${C1}/messages`, body: { body: "Hvala,\npogledat ću danas." } }]);
  await expect(log.getByRole("listitem")).toHaveCount(2);
  await expect(log.getByRole("listitem").last()).toContainText("Vi");
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  expect(await axe(page)).toEqual([]);
});

test("student: a failed send keeps the text and says that nothing is known to have arrived", async ({ page }) => {
  const server = await student(page);
  server.postStatus = 503;
  await page.goto(`/aplikacija/poruke/${C1}`);
  const field = page.getByLabel("Vaša poruka", { exact: true });
  await field.fill("Poruka koja možda nije stigla");
  await page.getByRole("button", { name: "Pošalji poruku" }).click();
  await expect(page.getByRole("alert")).toContainText("Nije jasno je li poruka stigla.");
  await expect(field).toHaveValue("Poruka koja možda nije stigla");
  await expect(page.getByRole("log", { name: "Poruke razgovora" }).getByRole("listitem")).toHaveCount(1);
});

test("a conversation the person is not a member of is 'not found', with nothing to write in", async ({ page }) => {
  await student(page);
  await page.goto(`/aplikacija/poruke/${OTHER}`);
  await expect(page.getByText("Ovaj razgovor ne postoji ili niste njegov član.")).toBeVisible();
  await expect(page.getByLabel("Vaša poruka", { exact: true })).toHaveCount(0);
  expect(await axe(page)).toEqual([]);
});

test("teacher: a group conversation with a group of a course; Esc closes the form and the focus goes back", async ({ page }) => {
  const server = await teacher(page);
  await page.goto("/aplikacija/poruke");
  await expect(page.getByText("Još nemate razgovora.")).toBeVisible();

  const opener = page.getByRole("button", { name: "Novi razgovor" });
  await opener.click();
  await expect(page.getByLabel("Pretraži osobe", { exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Pretraži osobe", { exact: true })).toHaveCount(0);
  await expect(opener).toBeFocused();

  await opener.click();
  await expect(page.getByRole("checkbox", { name: /Ana Šarić/ })).toBeVisible();
  await page.getByLabel("Pretraži osobe", { exact: true }).fill("sar");
  await expect(page.getByRole("checkbox", { name: /Ana Šarić/ })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Petra Izmišljena/ })).toHaveCount(0);
  await page.getByLabel("Pretraži osobe", { exact: true }).fill("");
  expect(await axe(page)).toEqual([]);

  await page.getByRole("button", { name: "Započni razgovor" }).click();
  await expect(page.getByText("Odaberite barem jednog primatelja.")).toBeVisible();
  expect(server.posts).toEqual([]);

  await page.getByRole("checkbox", { name: new RegExp(`^${COURSE_NAME} · Grupa A`) }).check();
  await expect(page.getByText("Odabranih primatelja: 2")).toBeVisible();
  await expect(page.getByLabel("Naslov grupnog razgovora (neobavezno)", { exact: true })).toHaveValue(`${COURSE_NAME} · Grupa A`);
  await page.getByLabel("Prva poruka", { exact: true }).fill("Dobar dan svima, termin konzultacija je u četvrtak.");
  await page.getByRole("button", { name: "Započni razgovor" }).click();

  await expect(page).toHaveURL(new RegExp(`/aplikacija/poruke/${C3}$`));
  expect(server.posts).toHaveLength(1);
  const sent = server.posts[0]?.body as { participantIds: string[]; title: string; body: string };
  expect([...sent.participantIds].sort()).toEqual([S1, S2].sort());
  expect(sent.title).toBe(`${COURSE_NAME} · Grupa A`);
  expect(sent.body).toBe("Dobar dan svima, termin konzultacija je u četvrtak.");
  await expect(page.getByRole("log", { name: "Poruke razgovora" })).toContainText("Dobar dan svima, termin konzultacija je u četvrtak.");
  expect(await axe(page)).toEqual([]);
});

for (const [width, height] of [[390, 800], [1280, 900]] as const) {
  test(`the list, the thread and the new conversation have no axe findings at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await student(page);
    await page.goto(`/aplikacija/poruke/${C1}`);
    await expect(page.getByRole("log", { name: "Poruke razgovora" })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.goto("/aplikacija/poruke");
    await page.getByRole("button", { name: "Novi razgovor" }).click();
    await expect(page.getByRole("checkbox", { name: /Iva Primjerić/ })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}
