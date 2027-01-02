// ED-16 (NF2-P14): "Povijest rada". The Prikaz menu item and Ctrl+K open
// the same dialog: the lists "Poslane verzije" and "Kopije rada", one version only for
// reading, and the way to "Usporedba predaja", a window of its own (ED-OGL-26, submission-compare.spec.ts). The server is the VIZ "puno" scenario with the
// version reads answered per test. Every text and identifier is invented.
import { axe, hiddenFocus, setTheme, settle } from "./a11y/check";
import { allTools, enterTool } from "./fixtures/bar-tool";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { fakeBlock, fakeDocument } from "../src/host/student/time-machine/fake-port";
import { generatedServer } from "./viz/server";

type Version = { kind: "checkpoint" | "submission"; revision: number; savedMinute: string; afterDeadline?: boolean };
type Reply = { status: number; json: unknown } | "hang";
/** What the versions read answers now; a test changes it before asking again. */
type Answer = { now: Reply };

const FULL: Version[] = [
  { kind: "submission", revision: 2, savedMinute: "2026-11-02T10:00:00.000Z", afterDeadline: false },
  { kind: "checkpoint", revision: 3, savedMinute: "2026-11-03T10:00:00.000Z" },
  { kind: "submission", revision: 4, savedMinute: "2026-11-04T10:00:00.000Z", afterDeadline: false },
];
const versions = (list: Version[]): Reply => ({ status: 200, json: { versions: list, nextBeforeRevision: null } });
const DOCUMENT = (revision: number) => fakeDocument([fakeBlock(1, "Ogledni uvod", 1), fakeBlock(2, `Ogledni odlomak verzije ${revision}.`)]);

async function server(page: Page, answer: Answer) {
  const asked: string[] = [];
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    // The list has two routes, and the second is asked after a 503: an outage is an outage of both.
    if (req.method() === "GET" && /\/versions(-v2)?$/u.test(path)) {
      asked.push(path);
      const reply = answer.now;
      if (reply === "hang") return undefined;
      return route.fulfill({ status: reply.status, json: reply.json });
    }
    const one = /\/versions\/(\d+)$/u.exec(path);
    if (req.method() === "GET" && one) {
      const revision = Number(one[1]);
      return route.fulfill({ json: { revision, document: DOCUMENT(revision) } });
    }
    if (req.method() === "GET" && path.endsWith("/compare")) {
      const url = new URL(req.url());
      return route.fulfill({ json: { from: Number(url.searchParams.get("from")), to: Number(url.searchParams.get("to")),
        blocks: [{ kind: "paragraph", change: "added", text: "Ogledni novi odlomak." }] } });
    }
    const result = generated.answer("student", req.method(), path);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
  return asked;
}

async function openEditor(page: Page, now: Reply) {
  const answer: Answer = { now };
  const asked = await server(page, answer);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  return { asked, answer, dialog: page.getByRole("dialog") };
}

/** The rows of the versions; the imports under them are read on their own and may come later. */
const versionRows = (dialog: Locator) => dialog.getByRole("listitem").and(dialog.page().locator(":not([data-import])"));

async function press(page: Page, name: string) {
  const button = page.getByRole("button", { name, exact: true }).first();
  await button.focus();
  await page.keyboard.press("Enter");
}

/** ED-PROTO-JEDNAKO (H1): the top bar has no "Povijest" button; the history opens from "Povijest rada" in the toolbar's Prikaz menu. */
async function openHistory(page: Page) {
  const view = page.locator('[data-editor-chrome] button[data-tool="view"]');
  if (await view.isVisible()) {
    await view.press("Enter");
  } else {
    // Folded by the prototype's fit() (ED-CIJELI): Više is a menu, Prikaz one of its items.
    await page.getByRole("toolbar").first().getByRole("button", { name: "Svi alati i naredbe", exact: true }).press("Enter");
    const palette = allTools(page);
    await expect(palette.dialog).toBeVisible();
    // The group's name narrows the list to what is about the view.
    await palette.search.fill("Prikaz pogled");
    await expect(palette.list.getByRole("option", { selected: true })).toHaveCount(1);
    const prikaz = palette.list.getByRole("option", { name: "Prikaz", exact: true });
    for (let i = 0; i < 20 && (await prikaz.getAttribute("aria-selected")) !== "true"; i++) await page.keyboard.press("ArrowDown");
    await expect(prikaz).toHaveAttribute("aria-selected", "true");
    await enterTool(page);
  }
  await page.getByRole("menuitem", { name: "Povijest rada" }).click();
}

for (const { width, theme } of [{ width: 1280, theme: "dark" as const }, { width: 390, theme: "light" as const }]) {
  test.describe(`ED-16 Povijest i usporedba ${width} px, ${theme}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("Povijest lists the versions, shows one only for reading and compares sent ones", async ({ page }, info) => {
      const { dialog } = await openEditor(page, versions(FULL));
      await setTheme(page, theme);
      await openHistory(page);
      await expect(dialog.getByRole("heading", { name: "Povijest rada" })).toBeVisible();
      await expect(dialog.getByRole("heading", { name: "Poslane verzije" })).toBeVisible();
      const rows = versionRows(dialog);
      await expect(rows).toHaveCount(3);
      const sent = dialog.getByRole("region", { name: "Poslane verzije" }).getByRole("listitem");
      await expect(sent).toHaveCount(2);
      await expect(sent.nth(0)).toContainText("Predaja 2");
      await expect(sent.nth(1)).toContainText("Predaja 1");
      const copies = dialog.getByRole("region", { name: "Kopije rada" }).getByRole("listitem");
      await expect(copies).toHaveCount(1);
      await expect(copies.first()).toContainText("Verzija 3");
      await axe(page, info, `work-history-list-${width}-${theme}`);
      await dialog.getByRole("button", { name: "Usporedi verzije" }).click();
      await expect(dialog.getByRole("heading", { name: "Usporedba predaja" })).toBeVisible();
      await expect(dialog.getByText("Ogledni novi odlomak.")).toBeVisible();
      // The window of the comparison can still be fading in.
      await settle(page);
      await axe(page, info, `work-history-compare-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await openHistory(page);
      await expect(rows).toHaveCount(3);

      const first = copies.first().getByRole("button", { name: /^Verzija 3/ });
      await first.focus();
      await page.keyboard.press("Enter");
      await expect(dialog.getByRole("document", { name: "Usporedba s točkom „Verzija 3”" })).toBeVisible();
      await dialog.getByRole("button", { name: "Tekst verzije" }).click();
      await expect(dialog.getByRole("document", { name: "Verzija 3, samo za čitanje" })).toBeVisible();
      await expect(dialog.getByText("Ogledni odlomak verzije 3.")).toBeVisible();
      await expect(dialog.getByRole("link", { name: "Reprodukcija" })).toHaveAttribute("href", /[?]iz=history&verzija=3$/);
      await axe(page, info, `work-history-version-${width}-${theme}`);
      await press(page, "Odustani");
      await expect(dialog.getByRole("heading", { name: "Poslane verzije" })).toBeVisible();
      await expect(rows).toHaveCount(3);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    });

    test("an unavailable list keeps the local text and Pokušaj ponovno asks again", async ({ page }, info) => {
      const { dialog, asked, answer } = await openEditor(page, { status: 503, json: { error: "unavailable" } });
      await setTheme(page, theme);
      await openHistory(page);
      await expect(dialog.getByRole("alert")).toHaveText("Verzije trenutačno nije moguće dohvatiti. Tekst na ovom uređaju je netaknut.");
      // The error can arrive while the whole dialog is still fading in.
      await settle(page);
      await axe(page, info, `work-history-error-${width}-${theme}`);
      const before = asked.length;
      answer.now = versions([]);
      await press(page, "Pokušaj ponovno");
      await expect(dialog.getByText("Nema poslanih verzija.")).toBeVisible();
      expect(asked.length).toBe(before + 1);
    });
  });
}

test.describe("ED-16 Povijest i usporedba, stanja i ulazi", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("while the list is read the dialog says it is loading", async ({ page }) => {
    const { dialog } = await openEditor(page, "hang");
    await openHistory(page);
    await expect(dialog.getByRole("status")).toHaveText("Učitavam verzije…");
  });

  // ED-POB-54: any two versions, and the student's note on a named one.
  test("an opened named version takes a note and compares with another one", async ({ page }, info) => {
    const named = FULL.map((version) => (version.revision === 3 ? { ...version, name: "Nacrt poglavlja" } : version));
    const { dialog } = await openEditor(page, versions(named));
    const written: unknown[] = [];
    await page.route("**/version-notes*", (route) => route.fulfill({ json: { notes: [{ revision: 3, note: "Ogledna bilješka." }], nextBeforeRevision: null } }));
    await page.route("**/checkpoints/3/note", (route) => {
      written.push(route.request().postDataJSON());
      return route.fulfill({ json: { revision: 3, note: "Druga bilješka." } });
    });
    await openHistory(page);
    await dialog.getByRole("button", { name: /^Nacrt poglavlja/u }).click();
    const note = dialog.getByRole("textbox", { name: /^Bilješka uz ovu verziju/u });
    await expect(note).toHaveValue("Ogledna bilješka.");
    await note.fill("Druga bilješka.");
    await dialog.getByRole("button", { name: "Spremi bilješku" }).click();
    await expect(dialog.getByRole("status").filter({ hasText: "Bilješka je spremljena" })).toBeVisible();
    expect(written).toEqual([{ note: "Druga bilješka." }]);
    await dialog.getByRole("button", { name: "Usporedi s drugom verzijom" }).click();
    await dialog.getByRole("combobox").selectOption("2");
    await expect(dialog.getByRole("document", { name: /^Razlika od/u })).toBeVisible();
    await expect(dialog.getByRole("combobox")).toBeFocused();
    await settle(page);
    await axe(page, info, "work-history-pair");
    await page.screenshot({ path: info.outputPath("work-history-pair.png") });
  });

  test("with one sent version there is nothing to compare", async ({ page }) => {
    const { dialog } = await openEditor(page, versions([FULL[0]!, FULL[1]!]));
    await openHistory(page);
    await expect(dialog.getByRole("heading", { name: "Poslane verzije" })).toBeVisible();
    await expect(versionRows(dialog)).toHaveCount(2);
    await dialog.getByRole("button", { name: "Usporedi verzije" }).click();
    await expect(dialog.getByText("Za usporedbu su potrebne dvije poslane verzije.", { exact: false })).toBeVisible();
    await expect(dialog.getByRole("combobox")).toHaveCount(0);
  });

  test("Prikaz, Povijest rada and Ctrl+K open the same dialog (ED-TRAKA-GORE: Povijest left the top bar for Prikaz)", async ({ page }) => {
    const { dialog } = await openEditor(page, versions(FULL));
    await openHistory(page);
    await expect(dialog.getByRole("heading", { name: "Poslane verzije" })).toBeVisible();
    await expect(versionRows(dialog)).toHaveCount(3);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await page.locator(".ProseMirror").first().click();
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog");
    await expect(palette).toBeVisible();
    await expect(palette.getByRole("combobox")).toHaveValue("");
    await page.keyboard.type("Povijest rada");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Poslane verzije" })).toBeVisible();
    await expect(versionRows(page.getByRole("dialog"))).toHaveCount(3);
  });
});
