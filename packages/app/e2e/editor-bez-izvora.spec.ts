import { startWithEditorPanel } from "./open-editor-panel";
// IDE-V3, IDE-R3, IDE-R13: the rim shows the citations without a source, the bar walks them one by one, and the status
// bar counts citations, places for review and comments beside the words. All invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const uid = (n: number) => `cdcdcdcd-cdcd-4dcd-8dcd-${String(n).padStart(12, "0")}`;
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const paragraph = (n: number, value: string) => ({ type: "paragraph", id: uid(n), children: [text(value)] });
const jcs = canonicalizeJcs({
  ...structuredClone(FIXTURE_V4),
  sources: [],
  nodes: [
    { type: "heading", id: uid(1), level: 1, children: [text("Kompost u školskom vrtu")] },
    paragraph(2, "Kompost zadržava vlagu u tlu [izvor] i smanjuje potrebu za zalijevanjem."),
    paragraph(3, "Slične se nalaze navodi i za manje vrtove (Ogledni, 2020) u gradu."),
    paragraph(4, "Udio organske tvari još treba provjeriti [?] prije predaje."),
    paragraph(5, "Učenici su sami pratili temperaturu hrpe [citat] tijekom zime."),
  ],
} as unknown as Parameters<typeof canonicalizeJcs>[0]);
const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

for (const [width, height] of [[390, 844], [1440, 900]] as const) test.describe(`${width}px`, () => {
  test.use({ viewport: { width, height }, ...(width === 390 ? { isMobile: true, hasTouch: true } : {}) });
  test(`citations without a source are counted, shown and walked at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    const fake = generatedServer("puno");
    await page.addInitScript(() => window.localStorage.setItem("ductura:editor:gutter", "1"));
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      const response = fake.answer("student", request.method(), pathname, request.postData());
      if (response === "hang") return;
      if (pathname !== "/api/v1/evidence/open") return route.fulfill(response);
      const result = JSON.parse(response.body ?? "{}");
      delete result.schemaVersion;
      return route.fulfill({ json: {
        ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
      } });
    });
    const shot = async (name: string) => {
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        await axe(page, info, `bez-izvora-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    await startWithEditorPanel(page);
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await sheet.getByText("Kompost zadržava").scrollIntoViewIfNeeded();
    await shot("rad");

    // The phone has its dock in place of the status bar.
    if (width === 1440) {
      const bar = page.locator("[data-status-bar]");
      await expect(bar.getByRole("button", { name: "0 navoda, otvori Literaturu" })).toBeVisible();
      await expect(bar.getByRole("button", { name: "3 za provjeru, otvori Pregled" })).toBeVisible();
      await expect(bar.locator('[data-status-count="comments"]')).toBeVisible();
      // The two marks that ask for a source and the typed citation are rings at the rim.
      await expect(page.locator("[data-gutter] button[title]")).toHaveCount(4);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.getByRole("tab", { name: "Izvori" }).or(page.getByRole("button", { name: "Izvori", exact: true })).first().click();
    const next = page.getByRole("button", { name: "Sljedeći navod bez izvora", exact: true });
    await expect(next).toBeVisible();
    await shot("izvori");
    await next.press("Enter");
    const more = page.getByRole("button", { name: "Sljedeći navod bez izvora ›" });
    await expect(page.getByText("Ovdje nedostaje izvor")).toBeVisible();
    // The narrow screen's panel is closed, and no selection menu lies over the window.
    await expect(page.getByRole("button", { name: "Zatvori panel" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reproduciraj odlomak" })).toHaveCount(0);
    await shot("prozor");
    await more.press("Enter");
    await expect(page.getByText("Navod nije povezan s izvorom")).toBeVisible();
    await more.press("Enter");
    await expect(page.getByText("Ovdje nedostaje izvor")).toBeVisible();
  });
});
