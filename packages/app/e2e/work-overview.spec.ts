// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao" as one picture, the same for the teacher ("Sažetak procesa")
// and the student. The kinds come from the real record, read and verified on the page. Everything is invented.
import { readFileSync } from "node:fs";

import { axe, setTheme, settle } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test, type Page } from "./fixtures/test";
import { overviewReplay } from "./fixtures/work-overview";

const COMPOSED = (JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as { route: string; name: string; response: { body: unknown } }[])
  .find((v) => v.route === "work.origin-composition-second.get" && v.name === "composed")!.response.body;

async function open(page: Page) {
  const { fixture, plans } = await overviewReplay();
  const { path, sessions } = await serveReplay(page, "teacher", fixture);
  const spans = sessions.map((s) => ({ from: s.startedAt, to: s.endedAt }));
  const put = (i: number) => ({ from: spans[i]!.to, to: spans[i]!.to });
  const summary = {
    summaryFormat: "ductus-process-summary-v1",
    sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: spans.length, items: spans },
    pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [3, 8].map((i) => ({ at: put(i), characters: 900, origin: "not_observed" })) },
    gaps: { evidenceKind: "observed", items: [] }, recordState: "complete",
  };
  await page.route("**/api/v1/process-summary", (r) => r.fulfill({ json: summary }));
  await page.route("**/api/v1/process-summary/details", (r) => r.fulfill({ json: {
    summary, activeEditingMinutes: plans.reduce((n, p) => n + p.minutes, 0),
    keyEvents: [{ kind: "import", at: put(2) }, { kind: "ai-transfer", at: put(5) }],
    sessionWords: spans.map((s, i) => ({ ...s, wordsAdded: plans[i]!.type + 1 + (plans[i]!.put?.[1] ?? 0) + (i > 0 ? plans[i]!.over ?? 0 : 0), wordsDeleted: 0 })),
    sessionRestores: spans.map((s, i) => ({ ...s, restored: i === 9 })),
  } }));
  await page.route("**/api/v1/works/*/origin-composition/v2", (r) => r.fulfill({ json: COMPOSED }));
  await page.goto(path.replace(/reprodukcija$/, "sazetak"));
  const region = page.getByRole("region", { name: "Kako je rad nastao" });
  await expect(region.getByText("Upisano", { exact: true })).toBeVisible();
  return region;
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`every session is one column in the replay's kinds, and a chosen one gives its figures (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const region = await open(page);
    const columns = region.getByRole("group", { name: "Sesije pisanja" }).getByRole("button");
    await expect(columns).toHaveCount(11);
    await expect(columns.nth(3)).toHaveAccessibleName(/^Sesija 4 od 11, Zalijepljeno 11\. 11\., 1 h 45 min, Upisano 221, Izmijenjeno 30, Zalijepljeno 90, Obrisano 52$/);
    await expect(columns.nth(2)).toHaveAccessibleName(/Uvezeno 7\. 11\..*Drugi unos 110/);
    await expect(columns.nth(5)).toHaveAccessibleName(/, AI pomoćnik 17\. 11\.,/);
    await expect(columns.nth(7)).toHaveAccessibleName(/Prihvaćen prijedlog 1/);
    await expect(columns.nth(9)).toHaveAccessibleName(/, Vraćena verzija 1\. 12\.,/);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await settle(page);
      await region.screenshot({ path: info.outputPath(`pregled-${width}-${theme}.png`) });
      await axe(page, info, `pregled-${width}-${theme}`);
    }
    await columns.nth(3).focus();
    await page.keyboard.press("Enter");
    await expect(columns.nth(3)).toHaveAttribute("aria-pressed", "true");
    await expect(region.getByRole("heading", { name: "Sesija 4 od 11" })).toBeVisible();
    await expect(region.locator('[data-kind="paste"]').filter({ hasText: "+" })).toHaveText("Zalijepljeno+90");
    await expect(region.getByRole("link", { name: "Pokreni ovu sesiju" })).toHaveAttribute("href", /reprodukcija\?iz=summary&sesija=2026-11-11T18%3A00%3A00\.000Z$/);
    await settle(page);
    await region.screenshot({ path: info.outputPath(`pregled-${width}-odabrana.png`) });
    await axe(page, info, `pregled-${width}-odabrana`);
    await region.getByText("Udio rada", { exact: true }).first().click();
    await expect(region.getByText("Umetnuto iz pomoćnika, 20", { exact: false })).toBeVisible();
    await axe(page, info, `pregled-${width}-udio`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
