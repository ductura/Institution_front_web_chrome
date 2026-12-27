// ED-POB-01, ED-POB-12: the menus beside the selection and on a right click fit what is selected.
// All invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

/** The work open. */
async function open(page: Page) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

for (const width of [390, 1440]) test.describe(`${width}px`, () => {
  test.use({ viewport: { width, height: width === 390 ? 844 : 900 } });

  test(`the menu beside the selection fits what is selected at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    const editor = await open(page);
    const look = async (name: string) => {
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await axe(page, info, `izbornik-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    };
    const bubble = page.locator("[data-selection-bubble]");
    // What does not fit goes to the next row, the menu never slides sideways.
    const noSlide = async () => expect(await bubble.evaluate((menu) => menu.scrollWidth - menu.clientWidth)).toBeLessThanOrEqual(0);
    await editor.locator("h2").first().click({ clickCount: 3 });
    await expect(bubble.getByRole("button", { name: "U podnaslov" })).toBeVisible();
    for (const name of ["Podebljano", "Kurziv", "Odloži"]) await expect(bubble.getByRole("button", { name })).toBeVisible();
    await expect(bubble.getByRole("button", { name: "Navod" })).toHaveCount(0);
    await noSlide();
    await look("naslov");
    const paragraph = editor.locator("p").first();
    await paragraph.click({ clickCount: 3 });
    await expect(bubble.getByRole("button", { name: "Kurziv" })).toBeVisible();
    await paragraph.click({ button: "right" });
    await expect(page.getByText("Ctrl+Shift+V lijepi običan tekst.")).toBeAttached();
    await look("desni");
    await page.keyboard.press("Escape");
    await editor.locator("[data-image-status]").first().click();
    await expect(bubble.getByRole("button", { name: "Ukloni" })).toBeVisible();
    await look("slika");
    // A click on a link opens its own card; the bubble is for a link marked by the keyboard or a drag.
    // Near the top, in the middle and near the bottom of the sheet the whole menu shows and leaves the words free.
    const link = editor.locator("a").first();
    for (const block of ["start", "end", "center"] as const) {
      // A caret in the link first, so that each round marks the words anew.
      await link.evaluate((node, at) => {
        node.closest<HTMLElement>('[contenteditable="true"]')!.focus({ preventScroll: true });
        getSelection()!.collapse(node.firstChild, 0);
        node.scrollIntoView({ block: at, behavior: "instant" });
      }, block);
      await expect(bubble).toHaveCount(0);
      // The scroll above hides the menu; the words are marked once it is over.
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      await link.evaluate((node) => getSelection()!.selectAllChildren(node));
      await expect(bubble.getByRole("button", { name: "Ukloni poveznicu" })).toBeVisible();
      await noSlide();
      await expect.poll(() => bubble.evaluate((menu) => {
        const box = menu.getBoundingClientRect();
        const words = getSelection()!.getRangeAt(0).getBoundingClientRect();
        // A point of the menu that something else covers, or that is off the screen, is not a point of the menu.
        const covered = [[box.left + 3, box.top + 3], [box.right - 3, box.top + 3], [box.left + 3, box.bottom - 3], [box.right - 3, box.bottom - 3]]
          .filter(([x, y]) => !menu.contains(document.elementFromPoint(x!, y!))).length;
        return { covered, overWords: box.top < words.bottom && box.bottom > words.top && box.left < words.right && box.right > words.left };
      }), block).toEqual({ covered: 0, overWords: false });
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/mjesto-${block}-${width}.png` });
    }
    await look("poveznica");
  });
});
