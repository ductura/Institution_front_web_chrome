import { test, expect } from "./fixtures/test";
import { annotatedReplay, interruptedReplay, serveReplay } from "./fixtures/replay-annotations";

test.use({ hasTouch: true });
for (const role of ["student", "teacher"] as const) {
  test(role + " explores a change and opens the same step in the player", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);
    const tracks = page.locator("[data-session-panel]");
    const toggle = tracks.locator('[aria-controls="rp-details"]');
    const view = page.locator("[data-explore]");
    await toggle.tap();
    await expect(view.getByText("Sesija 1, promjena 1", { exact: true })).toBeVisible();
    const details = page.locator("#rp-details > details");
    await details.locator("summary").first().tap();
    await expect(details.getByRole("slider", { name: "Promjena u sesiji" })).toHaveValue("1");
    await expect(details.getByRole("button", { name: "Sesija 1", exact: true })).toHaveAttribute("aria-current", "true");
    await view.getByRole("button", { name: "Zatvori pregled" }).tap();
    await tracks.getByRole("button", { name: "Sljedeća sesija" }).tap();
    await toggle.tap();
    await expect(view).toBeVisible();
    await expect(view.getByText("Sesija 1, promjena 1", { exact: true })).toBeVisible();
    await view.getByRole("combobox", { name: "Filtriraj po sesiji" }).selectOption("2");
    await view.getByRole("searchbox").fill("Prvi dio");
    await expect(view.getByText(/promjena 2$/)).toBeVisible();
    await view.getByRole("button", { name: "Dodaj oznaku" }).tap();
    await view.getByRole("button", { name: "Oznake (1)", exact: true }).tap();
    const open = view.getByRole("button", { name: "Otvori u reprodukciji" });
    await open.tap();
    const player = page.locator("[data-rp-window]");
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("2");
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await view.getByRole("button", { name: "Ukloni oznaku" }).tap();
    await view.getByRole("button", { name: "Prikaži sve promjene" }).tap();
    await view.getByRole("searchbox").fill("nema-ovakve-izmjene");
    await expect(view.getByRole("status")).toContainText("Nema promjena");
    await view.getByRole("searchbox").clear();
    await expect(open).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await view.getByRole("button", { name: "Zatvori pregled" }).tap();
    await expect(toggle).toBeFocused();
  });
}

for (const role of ["student", "teacher"] as const) {
  test(role + " keeps the exact return position and restores the filtered result", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);
    const tracks = page.locator("[data-session-panel]");
    await expect(tracks.getByRole("heading", { name: "Sesija 1" })).toBeVisible();
    await tracks.getByRole("button", { name: "Istraži promjene" }).tap();
    const view = page.locator("[data-explore]");
    const find = view.getByRole("searchbox");
    await find.fill("zavrsni");
    await expect(view.getByText("Sesija 3, promjena 4", { exact: true })).toBeVisible();
    await view.getByRole("button", { name: "Otvori u reprodukciji" }).tap();
    const slider = page.locator("[data-rp-window]").getByLabel("Položaj u zapisu");
    await expect(slider).toHaveValue("4");
    await slider.press("End");
    await expect(slider).toHaveValue("5");
    await page.keyboard.press("Escape");
    await expect(view.getByText("Sesija 3, promjena 5", { exact: true })).toBeVisible();
    await view.getByRole("button", { name: "Vrati rezultate" }).tap();
    await expect(find).toHaveValue("zavrsni");
    await expect(view.getByText("Sesija 3, promjena 4", { exact: true })).toBeVisible();
    await find.clear();
    const details = page.locator("#rp-details > details");
    await details.locator("summary").first().tap();
    await details.getByRole("button", { name: "Sesija 2", exact: true }).tap();
    await expect(view.getByText("Sesija 2, promjena 2", { exact: true })).toBeVisible();
    await details.getByLabel("Promjena u sesiji").press("End");
    await expect(view.getByText("Sesija 2, promjena 3", { exact: true })).toBeVisible();
  });
}

for (const role of ["student", "teacher"] as const) {
  test(role + " plays details inline and returns to the session link that opened the sheet", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);
    // A phone opens the chart by weeks; the columns checked below are sessions.
    await page.locator("[data-made]").getByText("Sesije", { exact: true }).click();
    const player = page.locator("[data-rp-window]");
    const tracks = page.locator("[data-session-panel]");
    await tracks.getByRole("button", { name: "Pusti sesiju ovdje" }).tap();
    await expect(tracks.getByRole("button", { name: "Zaustavi", exact: true })).toBeVisible();
    await expect(tracks.getByRole("button", { name: "Pusti sesiju ovdje" })).toBeVisible();
    await expect(tracks.getByRole("region", { name: "Tekst sesije 1" })).toContainText("Ogledni početak.");
    await expect(player).toBeHidden();
    await tracks.getByRole("button", { name: "Istraži promjene" }).tap();
    const details = page.locator("#rp-details > details");
    await details.locator("summary").first().tap();
    await details.getByRole("button", { name: "Sesija 2", exact: true }).tap();
    await details.getByRole("button", { name: "Reproduciraj samo sesiju 2" }).tap();
    await expect(player).toBeHidden();
    await expect(details.getByLabel("Promjena u sesiji")).toHaveValue("3");
    await expect(player).toBeHidden();
    await page.locator("#replay-sessions").click();
    for (const number of [3, 1, 2]) {
      const jump = details.getByRole("button", { name: "Skoči na sesiju " + number, exact: true });
      await jump.evaluate(button => button.addEventListener("click", () => {
        button.dataset.origin = String(button.getBoundingClientRect().top);
      }, { once: true }));
      await jump.tap();
      await expect(player.locator("[data-rp-scope]")).toHaveText("Sesija " + number);
      await expect(player.getByLabel("Položaj u zapisu")).toHaveValue(String([1, 2, 4][number - 1]));
      await player.getByRole("button", { name: "Natrag na reprodukciju rada", exact: true }).tap();
      await expect(jump).toBeFocused();
      await expect(page.locator("[data-made] button[aria-pressed]").nth(number - 1)).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => jump.evaluate(button => Math.abs(button.getBoundingClientRect().top - Number(button.dataset.origin)))).toBeLessThan(2);
    }
    await tracks.getByRole("button", { name: "Sakrij promjene" }).tap();
    await tracks.getByRole("button", { name: "Istraži promjene" }).tap();
    await expect(page.locator("[data-explore]").getByText("Sesija 1, promjena 1", { exact: true })).toBeVisible();
  });
}

for (const role of ["student", "teacher"] as const) {
  test(role + " sees how many changes the filters leave out and why", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(path);
    await page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" }).tap();
    const view = page.locator("[data-explore]");
    const count = view.locator("[data-hidden-count]");
    await expect(count).toBeEmpty();
    await view.getByRole("combobox", { name: "Filtriraj po sesiji" }).selectOption("2");
    await expect(count.locator("p")).toHaveText(["Promjene: prikazano 2 od 5, nije prikazano 3."]);
    await expect(count.getByRole("listitem")).toHaveText(["Izvan odabrane sesije: 3"]);
    await view.getByRole("searchbox").fill("Prvi dio");
    await expect(count.locator("p").first()).toHaveText("Promjene: prikazano 1 od 5, nije prikazano 4.");
    await expect(count.getByRole("listitem")).toHaveText(["Izvan odabrane sesije: 3", "Bez traženog teksta: 4"]);
    // The shell rules every plain list; the reasons are one wrapped line of text, without rules between them.
    expect(await count.getByRole("listitem").evaluateAll(items => items.map(item => getComputedStyle(item).borderBottomWidth))).toEqual(["0px", "0px"]);
    await expect(count).toContainText("Ista promjena može biti ubrojena u više razloga.");
    await view.getByRole("searchbox").fill("nema-ovakve-izmjene");
    await expect(count.locator("p").first()).toHaveText("Promjene: prikazano 0 od 5, nije prikazano 5.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await view.getByRole("button", { name: "Prikaži sve promjene" }).tap();
    await expect(count).toBeEmpty();
  });
}

for (const role of ["student", "teacher"] as const) {
  test(role + " finds a bookmarked change by the name of its kind, and the count agrees with the list", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.goto(path);
    await page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" }).tap();
    const view = page.locator("[data-explore]");
    const rows = view.getByRole("group", { name: "Rezultati pretrage" }).getByRole("button");
    await view.getByRole("combobox", { name: "Vrsta promjene" }).selectOption("paste");
    await expect(rows).toHaveCount(1);
    // The name stands only in the title of the change, never in the recorded text.
    const name = await rows.locator("strong").innerText();
    await rows.tap();
    await view.getByRole("button", { name: "Dodaj oznaku" }).tap();
    await view.getByRole("combobox", { name: "Vrsta promjene" }).selectOption("");
    await view.getByRole("button", { name: "Oznake (1)", exact: true }).tap();
    await view.getByRole("searchbox").fill(name);
    await expect(rows.locator("strong")).toHaveText([name]);
    await expect(view.locator("[data-hidden-count] p").first()).toHaveText("Promjene: prikazano 1 od 5, nije prikazano 4.");
  });
}

for (const role of ["student", "teacher"] as const) {
  test(role + " reads a moment between the changes before and after it, by keyboard at 360 px", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto(path);
    await page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" }).tap();
    const view = page.locator("[data-explore]");
    const around = view.getByRole("list", { name: "Prije i poslije ovog trenutka" });
    await expect(around.getByRole("listitem").first()).toHaveText("Početak zapisa");
    await expect(around.locator("[aria-current=true]")).toHaveText("Odabrani trenutak, 1");
    // The neighbours come from the whole record, also when the filters leave them out.
    await view.getByRole("combobox", { name: "Filtriraj po sesiji" }).selectOption("1");
    const next = around.getByRole("button").first();
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(around.locator("[aria-current=true]")).toHaveText("Odabrani trenutak, 2");
    await expect(around.locator("[aria-current=true]")).toBeFocused();
    await expect(view.getByRole("status")).toContainText("Promjena 2 je izvan odabranih filtara.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}

test("a gap in the record stands between the changes it separates", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", interruptedReplay());
  await page.goto(path);
  await page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" }).tap();
  const rows = page.locator("[data-explore]").getByRole("list", { name: "Prije i poslije ovog trenutka" }).getByRole("listitem");
  await expect(rows.filter({ hasText: "Praznina u zapisu nakon promjene 1" })).toHaveCount(1);
  const texts = await rows.allTextContents();
  const gap = texts.indexOf("Praznina u zapisu nakon promjene 1. Uzrok nepoznat.");
  expect(texts[gap - 1]).toBe("Odabrani trenutak, 1");
  expect(texts[gap + 1]).toContain("NASTAVAK");
});

// The fixture spells this word with š. Its ASCII spelling only comes from search.
// Observe writes as they happen, including ones undone before the next assertion.
function watchViewWrites(query: string) {
  const leaks = new Set<string>();
  const check = (channel: string, value: string) => {
    if (value.toLowerCase().includes(query)) leaks.add(channel);
  };
  const setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    check("storage", String(key));
    check("storage", String(value));
    setItem.call(this, key, value);
  };
  for (const method of ["pushState", "replaceState"] as const) {
    const write = History.prototype[method];
    History.prototype[method] = function (state, title, url) {
      write.call(this, state, title, url);
      check(method, location.href);
      check(method, JSON.stringify(history.state) ?? "");
    };
  }
  Object.assign(window, { viewLeaks: () => {
    check("URL", location.href);
    check("localStorage", JSON.stringify(localStorage));
    check("sessionStorage", JSON.stringify(sessionStorage));
    return [...leaks];
  } });
}

for (const role of ["student", "teacher"] as const) {
  test(role + " revisits earlier views by keyboard and starts a new history on reopening", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.setViewportSize({ width: role === "student" ? 360 : 1440, height: 800 });
    const query = "zavrsni";
    await page.addInitScript(watchViewWrites, query);
    await page.goto(path);
    const open = page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" });
    await open.tap();
    const view = page.locator("[data-explore]");
    const find = view.getByRole("searchbox");
    const session = view.getByLabel("Filtriraj po sesiji");
    const back = view.getByRole("button", { name: "Prethodni pogled" });
    const forward = view.getByRole("button", { name: "Sljedeći pogled" });
    await expect(back).toHaveCount(0);
    await session.selectOption("3");
    const leaks = new Set<string>();
    page.on("request", request => {
      const fields = [request.url(), request.postData() ?? "", JSON.stringify(request.headers())];
      if (fields.some(value => value.toLowerCase().includes(query))) leaks.add("request");
    });
    page.on("framenavigated", frame => {
      if (frame.url().toLowerCase().includes(query)) leaks.add("URL");
    });
    page.on("console", message => {
      if (message.text().toLowerCase().includes(query)) leaks.add("console");
    });
    const expectPrivate = async () => {
      expect(await page.evaluate(() => (window as unknown as { viewLeaks(): string[] }).viewLeaks())).toEqual([]);
      expect([...leaks]).toEqual([]);
    };
    await find.pressSequentially(query);
    await expect(view.getByText("Sesija 3, promjena 4", { exact: true })).toBeVisible();
    await view.getByRole("list", { name: "Prije i poslije ovog trenutka" }).getByRole("button").last().press("Enter");
    await expect(view.getByText(/Promjena 5 je izvan/)).toBeVisible();
    await back.press("Enter");
    await expect(view.getByText("Sesija 3, promjena 4", { exact: true })).toBeVisible();
    await expect(back).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(session).toHaveValue("3");
    await expect(find).toHaveValue("");
    await forward.press("Enter");
    await expect(find).toHaveValue(query);
    await expectPrivate();
    await page.keyboard.press("Enter");
    await view.getByRole("button", { name: "Vrati rezultate" }).press("Enter");
    await expect(view.getByText("Sesija 3, promjena 4", { exact: true })).toBeVisible();
    await back.press("Enter");
    await session.selectOption("2");
    await expect(forward).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
    await view.getByRole("button", { name: "Zatvori pregled" }).press("Enter");
    await open.tap();
    await expect(find).toHaveValue("");
    await expect(back).toHaveCount(0);
    await find.fill(query);
    await expect(view.getByText("Sesija 3, promjena 4", { exact: true })).toBeVisible();
    await view.getByRole("button", { name: "Otvori u reprodukciji" }).press("Enter");
    await expect(page.locator("[data-rp-window]").getByLabel("Položaj u zapisu")).toHaveValue("4");
    await page.keyboard.press("Escape");
    await expect(find).toHaveValue(query);
    await expectPrivate();
  });
}
