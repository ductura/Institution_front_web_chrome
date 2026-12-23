// PORUKE-WEB (poruke-u-obavijestima): the bell shows a new message, its line opens the conversation, the conversation is
// marked read, a reply is sent with the keyboard and shows at once, a new conversation starts with a recipient of the
// person's own institution, and axe finds nothing on the page. Invented data only; the server is faked per test with page.route.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { BLOCKING, WCAG_TAGS } from "./a11y/check";

const ME = "00000000-0000-4000-8000-0000000052a1";
const ANA = "00000000-0000-4000-8000-0000000052a2";
const BORNA = "00000000-0000-4000-8000-0000000052a3";
const C1 = "00000000-0000-4000-8000-0000000052c1";
const C2 = "00000000-0000-4000-8000-0000000052c2";
const now = new Date().toISOString().replace(/\.\d+Z$/, ".000Z");
const earlier = new Date(Date.now() - 60_000).toISOString().replace(/\.\d+Z$/, ".000Z");

const message = (n: number, conversationId: string, senderId: string, body: string, createdAt: string) => ({
  messageId: `00000000-0000-4000-8000-0000000052e${n}`, conversationId, senderId, body, createdAt,
});
const FIRST = message(1, C1, ANA, "Dobar dan, stigne li vam nacrt do petka?", earlier);

async function session(page: Page) {
  const writes: string[] = [];
  let thread = [FIRST];
  let unread = 1;
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/api/v1/")) writes.push(`${request.method()} ${new URL(request.url()).pathname} ${request.postData() ?? ""}`);
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: { roles: ["student"], institution: { slug: "izmisljeni-fakultet", displayName: "Ogledni fakultet" }, displayName: null, journalScope: "a".repeat(64), sessionTag: "b".repeat(64) },
  }));
  await page.route("**/api/v1/notifications/conversation-messages", (route) => route.fulfill({ json: {
    notifications: unread === 0 ? [] : [{ id: "00000000-0000-4000-8000-0000000052f1", kind: "conversation_message", targetId: C1, conversationId: C1, messageId: FIRST.messageId, createdAt: earlier, readAt: null, archivedAt: null, snoozedUntil: null }],
    nextBefore: null,
  } }));
  await page.route("**/api/v1/student/mentor-candidates", (route) => route.fulfill({ json: { candidates: [
    { teacherId: BORNA, name: { givenName: "Borna", familyName: "Borić" }, department: "Katedra za ogledne studije" },
  ] } }));
  const conversations = () => ({
    conversations: [{
      conversationId: C1, kind: "direct", title: null, createdBy: ANA, createdAt: earlier, memberIds: [ANA, ME],
      lastMessage: thread[thread.length - 1], unreadCount: unread,
    }],
    nextBefore: null,
  });
  await page.route("**/api/v1/conversations", async (route) => {
    if (route.request().method() === "POST") {
      const sent = route.request().postDataJSON() as { participantIds: string[]; body: string };
      const first = message(9, C2, ME, sent.body, now);
      return route.fulfill({ status: 201, json: {
        conversation: { conversationId: C2, kind: "direct", title: null, createdBy: ME, createdAt: now, memberIds: [ME, ...sent.participantIds], lastMessage: first, unreadCount: 0 },
        message: first,
      } });
    }
    return route.fulfill({ json: conversations() });
  });
  await page.route("**/api/v1/conversations/*/messages", async (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[4];
    if (route.request().method() === "POST") {
      const { body } = route.request().postDataJSON() as { body: string };
      const sent = message(thread.length + 1, id ?? C1, ME, body, now);
      thread = [...thread, sent];
      return route.fulfill({ status: 201, json: { message: sent } });
    }
    const messages = id === C1 ? [...thread].reverse() : [];
    return route.fulfill({ json: { conversationId: id, messages, nextBefore: null } });
  });
  await page.route("**/api/v1/conversations/*/read", (route) => {
    unread = 0;
    return route.fulfill({ status: 204 });
  });
  return writes;
}

test("the bell's new message opens the conversation, which is read and answered with the keyboard, and passes axe", async ({ page }) => {
  const writes = await session(page);
  await page.goto("/aplikacija/");
  await page.getByRole("button", { name: /^Obavijesti, nepročitanih: 1$/ }).click();
  const line = page.getByRole("link", { name: /Nova poruka u razgovoru/ });
  await expect(line).toHaveAttribute("href", `/aplikacija/poruke/${C1}`);
  await line.click();

  await expect(page).toHaveURL(new RegExp(`/aplikacija/poruke/${C1}$`));
  const log = page.getByRole("log", { name: "Poruke razgovora" });
  await expect(log).toContainText("Dobar dan, stigne li vam nacrt do petka?");
  await expect.poll(() => writes.filter((w) => w.startsWith(`POST /api/v1/conversations/${C1}/read`)).length).toBe(1);

  const field = page.getByRole("textbox", { name: "Vaša poruka" });
  await field.click();
  await page.keyboard.type("Stigne, šaljem u četvrtak.");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Lijep pozdrav");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "Poruka je poslana." })).toBeVisible();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await expect(log.getByRole("listitem").last()).toContainText("Vi");
  await expect(log.getByRole("listitem").last()).toContainText("Stigne, šaljem u četvrtak.\nLijep pozdrav");
  const sent = writes.filter((w) => w.startsWith(`POST /api/v1/conversations/${C1}/messages `)).map((w) => JSON.parse(w.slice(w.indexOf("{"))) as unknown);
  expect(sent).toEqual([{ body: "Stigne, šaljem u četvrtak.\nLijep pozdrav", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);

  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);
});

test("a new conversation starts from the keyboard with a person of the institution; Escape closes the form", async ({ page }) => {
  const writes = await session(page);
  await page.goto("/aplikacija/poruke");
  const open = page.getByRole("button", { name: "Novi razgovor" });
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("searchbox", { name: "Pretraži osobe" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(page.getByRole("searchbox", { name: "Pretraži osobe" })).toHaveCount(0);

  await page.keyboard.press("Enter");
  await page.keyboard.type("borna");
  const borna = page.getByRole("checkbox", { name: "Borna Borić" });
  await borna.focus();
  await page.keyboard.press("Space");
  await expect(borna).toBeChecked();
  await expect(page.getByText("Odabran je 1 primatelj.")).toBeVisible();
  await page.getByRole("textbox", { name: "Prva poruka" }).fill("Dobar dan, mogu li doći na konzultacije?");

  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => BLOCKING.includes(v.impact ?? ""))).toEqual([]);

  await page.getByRole("button", { name: "Započni razgovor" }).press("Enter");
  await expect(page).toHaveURL(new RegExp(`/aplikacija/poruke/${C2}$`));
  const starts = writes.filter((w) => w.startsWith("POST /api/v1/conversations ")).map((w) => JSON.parse(w.slice("POST /api/v1/conversations ".length)) as unknown);
  expect(starts).toEqual([{ participantIds: [BORNA], body: "Dobar dan, mogu li doći na konzultacije?", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
});

test("someone else's conversation says so and offers nothing to write", async ({ page }) => {
  await session(page);
  await page.route("**/api/v1/conversations/*/messages", (route) => route.fulfill({ status: 404, json: { error: "not_found", code: "not_found" } }));
  await page.goto(`/aplikacija/poruke/${C2}`);
  await expect(page.getByText("Ovaj razgovor ne postoji ili niste njegov član.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Vaša poruka" })).toHaveCount(0);
});
