// NOVO-1: "Provjera izvora u katalozima" in "Uskladi literaturu". It says what is sent before anything is, asks only on
// the button, sends only the bibliographic fields, and "not found" is said to be a question for the person. The
// manuscript, the sources and the catalogue's answers are invented in this test.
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
const sid = (n: number) => `abababab-abab-4bab-8bab-00000000000${n}`;
const by = (family: string, given: string) => [{ kind: "person", family, given }];
const SOURCES = [
  { id: sid(1), type: "article", authors: by("Primjerić", "Ana"), year: 2019, title: "Ogledni članak o kompostu", journal: "Ogledni časopis", volume: "4", issue: "1", pages: "11-20" },
  { id: sid(2), type: "book", authors: by("Uzorković", "Borna"), year: 2021, title: "Ogledna knjiga o vrtu", place: "Zagreb", publisher: "Ogledna naklada" },
  { id: sid(3), type: "article", authors: by("Ogledić", "Cvita"), year: 2017, title: "Ogledni povučeni rad", journal: "Ogledni časopis", volume: "2", issue: "3", pages: "1-9" },
  { id: sid(4), type: "book", authors: by("Probnić", "Dora"), year: 2015, title: "Ogledni zbornik kvarta", place: "Osijek", publisher: "Ogledna naklada" },
];
const ANSWERS: Record<string, unknown> = {
  [SOURCES[0]!.title]: { verdict: "found", matchedTitle: SOURCES[0]!.title },
  [SOURCES[1]!.title]: { verdict: "not-found" },
  [SOURCES[2]!.title]: { verdict: "found", matchedTitle: SOURCES[2]!.title, retraction: { kind: "retracted", source: "crossref", noticeDoi: "10.5555/primjer", date: "2020-01-01" } },
  [SOURCES[3]!.title]: { verdict: "not-indexed" },
};
const jcs = canonicalizeJcs({ ...structuredClone(FIXTURE_V4), sources: SOURCES } as unknown as Parameters<typeof canonicalizeJcs>[0]);

for (const [width, height] of [[400, 860], [1440, 900]] as const) {
  test(`the sources are looked up only on the button and each says what the catalogues hold at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    const asked: Record<string, string>[] = [];
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname === "/api/v1/citations/verify-existence") {
        asked.push(Object.fromEntries(url.searchParams));
        return route.fulfill({ json: ANSWERS[url.searchParams.get("title") ?? ""] });
      }
      const response = fake.answer("student", request.method(), url.pathname, request.postData());
      if (response === "hang") return;
      if (url.pathname !== "/api/v1/evidence/open") return route.fulfill(response);
      const result = JSON.parse(response.body ?? "{}");
      delete result.schemaVersion;
      return route.fulfill({ json: {
        ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
      } });
    });
    await page.goto(`/aplikacija${work.path}`);
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    const tab = page.getByRole("tab", { name: /^Izvori/u });
    if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
    await tab.click();
    await page.getByRole("button", { name: "Uskladi literaturu", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "Uskladi literaturu" });
    await dialog.getByText("Provjera izvora u katalozima").click();
    const part = dialog.locator("[data-existence]");
    await expect(part).toContainText("Tekst rada i podaci o vama ne šalju se.");
    expect(asked).toEqual([]);

    await part.getByRole("button", { name: "Provjeri izvore" }).click();
    await expect(part.getByRole("status")).toHaveText("Izvora 4: pronađeno 2, od toga povučeno 1, nije pronađeno 1, domaćih 1.");
    const rows = part.getByRole("listitem");
    await expect(rows.nth(0)).toContainText("Rad je povučen. Obavijest: https://doi.org/10.5555/primjer");
    await expect(rows.nth(1)).toContainText("Nije pronađen, provjerite sami");
    await expect(part).toContainText("to ne znači da ne postoji");
    expect(asked).toHaveLength(4);
    expect(asked[0]).toEqual({ title: "Ogledni članak o kompostu", authors: "Primjerić, Ana", year: "2019", container: "Ogledni časopis" });
    for (const query of asked) expect(Object.keys(query).filter((key) => !["title", "authors", "year", "container"].includes(key))).toEqual([]);

    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await part.evaluate((node) => node.scrollIntoView({ block: "center" }));
      await axe(page, info, `izvori-katalog-${width}-${theme}`);
    }
  });
}
