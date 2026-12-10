// PROC-RAZGOVOR-WEB: the teacher asks for questions for the conversation about a submitted work, reads them as the
// Assistant's unreliable suggestion, edits one, saves it and discards another. The server is the "puno" scenario's
// own (contract vectors); nothing is faked in the test but the day. Every text and identifier is invented.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { generatedServer } from "./viz/server";

async function teacher(page: Page, seen: string[]) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    seen.push(`${req.method()} ${path}`);
    const result = server.answer("teacher", req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
}

const main = (page: Page) => page.locator("main");

// The four widths of the screenshots that go with SPREMAN (1440, 1250, 1050, 400).
for (const width of [1440, 1250, 1050, 400]) {
  test(`PROC-RAZGOVOR-WEB: suggested questions are marked, editable and saved only on request (${width} px)`, async ({ page }, info) => {
    const seen: string[] = [];
    await page.setViewportSize({ width, height: 1000 });
    await teacher(page, seen);
    await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}/priprema-razgovora`);
    await setTheme(page, "light");
    const ask = main(page).getByRole("button", { name: "Predloži pitanja za razgovor" });
    await ask.scrollIntoViewIfNeeded();
    // Nothing is asked until the teacher asks.
    expect(seen.some((s) => s.includes("question-suggestions"))).toBe(false);
    await ask.focus();
    await page.keyboard.press("Enter");

    await expect(main(page).getByText("Prijedlog Asistenta (AI)")).toBeVisible();
    await expect(main(page).getByText(/Prijedlog je nepouzdan/)).toBeVisible();
    const items = main(page).locator("section[aria-labelledby=suggest-title] ol li");
    const count = await items.count();
    expect(count).toBeGreaterThan(0);
    expect(seen.filter((s) => s.startsWith("POST") && s.endsWith("/interview/questions"))).toHaveLength(0);
    await axe(page, info, `predlozi-pitanja-${width}`);
    await page.screenshot({ path: info.outputPath(`predlozi-pitanja-${width}.png`), fullPage: true });

    // Edit the first one and save it: the server is asked once, with the edited text, and the draft leaves the list.
    const first = items.first().getByRole("textbox");
    await first.fill("Izmišljeno uređeno pitanje o metodi?");
    await items.first().getByRole("button", { name: "Spremi pitanje" }).click();
    await expect(main(page).getByText("Pitanje je spremljeno na poslužitelju.")).toBeVisible();
    expect(seen.filter((s) => s.startsWith("POST") && s.endsWith("/interview/questions"))).toHaveLength(1);
    await expect(items).toHaveCount(count - 1);

    // Discarding never calls the server.
    if (count > 1) {
      await items.first().getByRole("button", { name: "Odbaci prijedlog" }).click();
      await expect(items).toHaveCount(count - 2);
      expect(seen.filter((s) => s.startsWith("POST") && s.endsWith("/interview/questions"))).toHaveLength(1);
    }
    // The page never speaks of points, grades, rank or authorship.
    const text = (await main(page).innerText()).toLowerCase();
    for (const word of ["bodov", "ocjena", "rangir", "autorstv", "plagij"]) expect(text).not.toContain(word);
  });
}

test("PROC-RAZGOVOR-WEB: an empty draft is not saved and says so", async ({ page }) => {
  const seen: string[] = [];
  await teacher(page, seen);
  await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}/priprema-razgovora`);
  await main(page).getByRole("button", { name: "Predloži pitanja za razgovor" }).click();
  const item = main(page).locator("section[aria-labelledby=suggest-title] ol li").first();
  await item.getByRole("textbox").fill("   ");
  await item.getByRole("button", { name: "Spremi pitanje" }).click();
  await expect(item.getByText("Napišite pitanje prije spremanja.")).toBeVisible();
  expect(seen.filter((s) => s.startsWith("POST") && s.endsWith("/interview/questions"))).toHaveLength(0);
});
