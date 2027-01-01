// IDE-T1: on a phone, in the reading view, an open comment is a card under its own paragraph, with no side
// panel, and nothing leaves the screen. Same invented scenario and threads as brojac-komentara.spec.ts.
import { axe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

type Paragraph = { nodeId: string; text: string };

const thread = (n: number, state: "open" | "resolved", at: Paragraph) => ({
  threadId: `00000000-0000-4000-8000-0000000000e${n}`, commentId: `00000000-0000-4000-8000-0000000000f${n}`, position: 1,
  authorRole: "teacher", isOwn: false, body: `Ogledni komentar ${n}.`, state,
  createdWindow: "2026-11-04T10:00:00.000Z", deletedWindow: null,
  anchor: { nodeId: at.nodeId, quote: at.text.slice(0, 10), prefix: "", suffix: at.text.slice(10, 20), startHint: 0, endHint: 10 },
});

async function student(page: Page, comments: () => Promise<unknown[]>) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST" && path.endsWith("/comments/list")) return route.fulfill({ json: { comments: await comments() } });
    const result = server.answer("student", req.method(), path);
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

async function skipGuide(page: Page) {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
}

test("IDE-T1: at 400 px Čitanje shows the open comment as a card under its paragraph", async ({ page }, info) => {
  await page.setViewportSize({ width: 400, height: 844 });
  let found: (at: Paragraph) => void = () => undefined;
  const anchored = new Promise<Paragraph>((resolve) => { found = resolve; });
  await student(page, async () => {
    const at = await anchored;
    return [thread(1, "open", at), thread(2, "resolved", at)];
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  const drawn = page.locator(".ProseMirror p[data-node-id]");
  await expect(drawn.filter({ hasText: /\S.{18,}\S/u })).not.toHaveCount(0);
  const paragraph = await drawn.evaluateAll((nodes) => {
    const own = (node: Element) => {
      const copy = node.cloneNode(true) as Element;
      copy.querySelectorAll("[contenteditable=false]").forEach((widget) => widget.remove());
      return copy.textContent ?? "";
    };
    const hit = nodes.find((node) => own(node).trim().length >= 20);
    return hit ? { nodeId: hit.getAttribute("data-node-id") ?? "", text: own(hit) } : null;
  });
  expect(paragraph).not.toBeNull();
  found(paragraph!);

  const card = page.locator("[data-inline-comment]");
  await expect(card).toHaveCount(0); // writing: no cards in the text
  // On a phone the reading view is chosen under all tools.
  await page.getByRole("button", { name: "Svi alati i naredbe" }).click();
  await page.getByRole("combobox", { name: "Pretraži naredbe" }).fill("Čitanje");
  await page.getByRole("option", { name: /^Čitanje$/u }).click();
  await page.getByRole("button", { name: "Prijeđi na čitanje" }).click();
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Ogledni komentar 1.");
  // The card is the next block after its own paragraph and no side panel is open.
  expect(await card.evaluate((el) => el.previousElementSibling?.getAttribute("data-node-id"))).toBe(paragraph!.nodeId);
  await expect(page.getByRole("tab", { name: /^Mentor/ })).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400);
  const box = (await card.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(400);
  const reply = card.getByRole("button", { name: "Odgovori" });
  expect((await reply.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(card).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const narrow = (await card.boundingBox())!;
  expect(narrow.x).toBeGreaterThanOrEqual(0);
  expect(narrow.x + narrow.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 400, height: 844 });
  await axe(page, info, "komentar-u-citanju", { singleDocument: true });
  if (process.env.SHOTS) { await card.scrollIntoViewIfNeeded(); await page.screenshot({ path: "../../docs/snimke/komentari-u-citanju/citanje-400.png", scale: "css" }); }
  await reply.click();
  await expect(page.getByRole("tab", { name: /^Mentor/ })).toBeVisible();
});
