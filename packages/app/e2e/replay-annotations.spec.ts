import { createHash } from "node:crypto";
import { axe, settle } from "./a11y/check";
import { cssTies } from "./css/pravila";
import { expect, test, type Page } from "./fixtures/test";
import { annotatedReplay, interruptedReplay, notReceivedReplay, serveReplay, FIRST_PART, OWN_TEXT, SECOND_PART,
  SESSION_TAG, PASTE_TEXT, PASTE_THRESHOLD, type ReplayRole } from "./fixtures/replay-annotations";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", locale: "hr-HR", timezoneId: "Europe/Zagreb" });
/* Chromium repaints only what changed, so an antialiased rounded corner keeps traces of how the page got there
   (load order, timing), whatever the role. Painting whole tiles makes equal pages equal, pixel for pixel. */
test.use({ launchOptions: { args: ["--disable-partial-raster"] } });

// The window has no palette of its own: it follows the app's theme, chosen in the app's own display settings.
const themes = [
  ["dark", "Tamna"],
  ["light", "Svijetla"],
] as const;
const player = (page: Page) => page.locator("[data-rp-window]");
const changes = (page: Page) => player(page).getByRole("region", { name: "Zapis promjena po skupinama" });
const current = (page: Page) => changes(page).locator('button[aria-current="step"]');

async function open(page: Page, role: ReplayRole, at = 2) {
  const fixture = await annotatedReplay();
  const served = await serveReplay(page, role, fixture);
  await page.goto(served.path + "?promjena=" + at);
  await expect(player(page)).toBeVisible();
  await expect(player(page).getByText("Promjena " + at + " od 5", { exact: true }).first()).toBeAttached();
  return served;
}

/** The phone's change row, named by the change it shows; it opens the list as a drawer. */
const mobileRow = (page: Page) => player(page).locator("[data-rp-mobile-row]");

async function showChanges(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) <= 900) {
    const close = player(page).getByRole("button", { name: "Zatvori tijek pisanja", exact: true });
    if (!await close.isVisible()) await mobileRow(page).click();
  }
}

async function hideChanges(page: Page) {
  const close = player(page).getByRole("button", { name: "Zatvori tijek pisanja", exact: true });
  if (await close.isVisible()) await close.click();
}

/** "Izgled" opens the app's panel over the window; closing it with Escape leaves the window open. */
async function chooseTheme(page: Page, theme: (typeof themes)[number]) {
  await player(page).getByRole("button", { name: "Izgled", exact: true }).click();
  const look = page.getByRole("complementary", { name: "Postavke izgleda", exact: true });
  await look.getByRole("button", { name: theme[1], exact: true }).click();
  await expect(look.getByRole("button", { name: theme[1], exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(look).toHaveCount(0);
  await expect(player(page)).toBeVisible();
  await expect(player(page).getByRole("button", { name: "Izgled", exact: true })).toBeFocused();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme[0]);
  await settle(page);
}

async function openSettings(page: Page) {
  await player(page).getByRole("button", { name: "Postavke", exact: true }).click();
  return player(page).getByRole("dialog", { name: "Postavke", exact: true });
}

/** The paper and the size of the text are in the second dialog, opened from the last row of the settings. */
async function openMore(page: Page) {
  await (await openSettings(page)).getByRole("button", { name: "Ostalo, Otvori", exact: true }).click();
  return player(page).getByRole("dialog", { name: "Ostalo", exact: true });
}

async function choosePaper(page: Page, paper: "Svijetli" | "Tamni") {
  const settings = await openMore(page);
  await settings.getByRole("group", { name: "Papir", exact: true }).getByRole("button", { name: paper, exact: true }).click();
  await settings.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
  await settle(page);
}

/** Compare every decoded pixel; allow only sparse rounding at antialiased rounded borders, with no masks. */
async function pixelDifference(page: Page, first: Buffer, second: Buffer) {
  return page.evaluate(async ({ first, second }) => {
    const decode = async (text: string) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(text), c => c.charCodeAt(0))], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Missing pixel comparison context");
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      return ctx.getImageData(0, 0, canvas.width, canvas.height);
    };
    const [a, b] = await Promise.all([decode(first), decode(second)]);
    if (a.width !== b.width || a.height !== b.height) throw new Error("Player dimensions differ between roles");
    let changed = 0, maxDelta = 0, alphaChanges = 0;
    let x1 = a.width, y1 = a.height, x2 = -1, y2 = -1;
    for (let i = 0; i < a.data.length; i += 4) {
      const delta = Math.max(...[0, 1, 2].map(c => Math.abs(a.data[i + c]! - b.data[i + c]!)));
      if (a.data[i + 3] !== b.data[i + 3]) alphaChanges++;
      if (delta === 0) continue;
      changed++; maxDelta = Math.max(maxDelta, delta);
      const x = (i / 4) % a.width, y = Math.floor(i / 4 / a.width);
      x1 = Math.min(x1, x); y1 = Math.min(y1, y); x2 = Math.max(x2, x); y2 = Math.max(y2, y);
    }
    return { width: a.width, height: a.height, changed, maxDelta, alphaChanges,
      bounds: changed === 0 ? null : [x1, y1, x2, y2] };
  }, { first: first.toString("base64"), second: second.toString("base64") });
}

for (const role of ["student", "teacher"] as const) {
  for (const width of [1440, 400]) {
    test(role + ": annotations survive every event and overlapping marks at " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
      const { seen } = await open(page, role);
      expect(seen.pages).toEqual([0, 2]);
      await showChanges(page);
      await expect(current(page)).toContainText("Prihvaćen prijedlog nastavnika");
      await expect(current(page)).not.toContainText("Vraćena verzija");
      await hideChanges(page);
      await player(page).getByRole("button", { name: "Sljedeća promjena", exact: true }).click();
      await showChanges(page);
      await expect(current(page)).toContainText("Vraćena verzija 2 kao verzija 6");
      await expect(current(page)).toContainText("Prihvaćen prijedlog nastavnika");
      await changes(page).getByRole("button", { name: "Prikaži stanje prije ove promjene", exact: true }).click();
      await hideChanges(page);
      await expect(player(page).getByRole("document")).toContainText(FIRST_PART.trim());
      await expect(player(page).getByRole("document")).not.toContainText(SECOND_PART.trim());
      await showChanges(page);
      await changes(page).getByRole("button", { name: "Prikaži stanje poslije ove promjene", exact: true }).click();
      await hideChanges(page);
      await expect(player(page).getByRole("document")).toContainText(SECOND_PART.trim());
      await player(page).getByRole("button", { name: "Sljedeća promjena", exact: true }).click();
      await showChanges(page);
      await expect(current(page)).not.toContainText("Prihvaćen prijedlog");
      await expect(current(page)).not.toContainText("Vraćena verzija");
    });
  }

  for (const mode of ["tampered", "foreign"] as const) {
    test(role + ": " + mode + " record never renders a partial replay", async ({ page }) => {
      const served = await serveReplay(page, role, await annotatedReplay(), mode);
      await page.goto(served.path + "?promjena=2");
      const warning = mode === "tampered"
        ? /Zapis promjena ne slaže se s provjerom, pa reprodukcija nije prikazana/
        : role === "student" ? /Reprodukcija/ : /Promjene rada/;
      await expect(page.getByRole("main").getByRole("alert").filter({ hasText: warning })).toBeVisible();
      await expect(player(page)).toHaveCount(0);
      await expect(page.getByText(OWN_TEXT, { exact: false })).toHaveCount(0);
      expect(served.seen.pages).toEqual(mode === "tampered" ? [0, 2] : [0]);
      expect(served.seen.summaries).toBe(0);
    });
  }

  test(role + ": a step that cannot produce the recorded text stops replay at the named part", async ({ page }) => {
    const fixture = await annotatedReplay();
    const segments = [...fixture.record.segments];
    // The bytes agree with the head. Only applying the last step reveals that its result
    // disagrees with the recorded document, after a valid first page.
    const changed = PASTE_TEXT.replace("Ogledna", "Izmjena");
    expect(segments[2]).toContain(PASTE_TEXT);
    segments[2] = segments[2]!.replace(PASTE_TEXT, changed);
    const head = { segmentCount: segments.length, segmentHash: createHash("sha256").update(segments[2]).digest("hex") };
    const { path, seen } = await serveReplay(page, role, { ...fixture, record: { ...fixture.record, segments, head } });
    await page.goto(path + "?promjena=2");
    const warning = page.getByRole("main").getByRole("alert").filter({ hasText: "Prvo neslaganje je u dijelu 3 od 3." });
    await expect(warning).toBeVisible();
    await expect(warning).toContainText("To govori samo o zapisu, ne o tome kako je rad pisan.");
    await expect(player(page)).toHaveCount(0);
    await expect(page.getByText(OWN_TEXT, { exact: false })).toHaveCount(0);
    await expect(page.getByText(changed, { exact: false })).toHaveCount(0);
    expect(seen.pages).toEqual([0, 2]);
    expect(seen.summaries).toBe(0);
  });

  test(role + ": 409 discards the old annotations before restarting the whole read", async ({ page }) => {
    const { path, seen } = await serveReplay(page, role, await annotatedReplay(), "restart");
    await page.goto(path + "?promjena=2");
    await expect(player(page)).toBeVisible();
    expect(seen.pages).toEqual([0, 2, 0, 2]);
    await expect(player(page).getByText(/Prihvaćen prijedlog nastavnika|Vraćena verzija/)).toHaveCount(0);
    await expect(player(page).getByRole("document")).toContainText(FIRST_PART.trim());
  });

  test(role + ": before a resumed step is the verified resume document", async ({ page }, info) => {
    await page.setViewportSize({ width: 400, height: 844 });
    const { path } = await serveReplay(page, role, interruptedReplay());
    await page.goto(path + "?promjena=2");
    await expect(player(page)).toBeVisible();
    await expect(player(page).getByRole("document")).toContainText("NASTAVAK OBNOVLJENO");
    await showChanges(page);
    await expect(player(page).getByRole("note").filter({ hasText: /Praznina u zapisu/ }).first()).toBeVisible();
    await changes(page).getByRole("button", { name: "Prikaži stanje prije ove promjene", exact: true }).click();
    await hideChanges(page);
    const document = player(page).getByRole("document");
    await expect(document).toContainText("OBNOVLJENO");
    await expect(document).not.toContainText("PRVO");
    await expect(document).not.toContainText("NASTAVAK");
    await chooseTheme(page, themes[1]);
    await showChanges(page);
    await axe(page, info, role + "-resume-before-light", { singleDocument: true });
  });

  test(role + ": access rejection prevents replay and summary reads", async ({ page }) => {
    const { path, seen } = await serveReplay(page, role, await annotatedReplay(), "denied");
    await page.goto(path + "?promjena=2");
    if (role === "student") await expect(page.getByRole("heading", { name: "Nemate pristup ovom prikazu", exact: true })).toBeVisible();
    else await expect(page.getByRole("main").getByText("Prijavite se nastavničkim računom.", { exact: true })).toBeVisible();
    await expect(player(page)).toHaveCount(0);
    expect(seen.pages).toEqual([]);
    expect(seen.summaries).toBe(0);
  });

  test(role + ": ending the current session removes the work from the open player", async ({ page }) => {
    await open(page, role);
    await expect(player(page).getByRole("document")).toContainText(OWN_TEXT);
    await page.evaluate(tag => {
      const value = JSON.stringify([tag]);
      localStorage.setItem("ductus-session-ended", value);
      window.dispatchEvent(new StorageEvent("storage", { key: "ductus-session-ended", newValue: value }));
    }, SESSION_TAG);
    await expect(player(page)).toHaveCount(0);
    await expect(page.getByText(OWN_TEXT, { exact: false })).toHaveCount(0);
  });

  test(role + ": the theme, the paper and the text size persist", async ({ page }) => {
    const { seen } = await open(page, role, 5);
    await expect.poll(() => seen.summaries).toBe(1);
    await expect(page.locator('[data-key="paste-big"]')).toContainText("više od " + PASTE_THRESHOLD + " znakova");
    await chooseTheme(page, themes[1]);
    const pasted = player(page).getByRole("document").locator('[data-origin="pasted"]').first();
    await choosePaper(page, "Svijetli");
    await expect(pasted).toHaveCSS("background-color", "rgb(236, 216, 241)");
    await expect(pasted).toHaveCSS("color", "rgb(37, 37, 31)");
    await choosePaper(page, "Tamni");
    await expect(pasted).toHaveCSS("background-color", "rgb(75, 47, 85)");
    await expect(pasted).toHaveCSS("color", "rgb(241, 213, 250)");
    const look = await openMore(page);
    await look.getByRole("button", { name: "115 %", exact: true }).click();
    await look.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
    await page.reload();
    await expect(player(page)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    const restored = await openMore(page);
    for (const name of ["Tamni", "115 %"]) await expect(restored.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ductura.replay.display") ?? "{}"));
    expect(stored).toEqual({ zoom: 1.15 });
  });

  test(role + ": both themes and both papers retain accessible controls on desktop and rotated phone", async ({ page }, info) => {
    test.setTimeout(120_000);
    const failures: { label: string; error: string }[] = [];
    const audit = async (label: string) => {
      try { await axe(page, info, label, { singleDocument: true }); }
      catch (error) { failures.push({ label, error: error instanceof Error ? error.message : String(error) }); }
    };
    await open(page, role, 3);
    const lanes = player(page).getByRole("button", { name: "Sesije", exact: true });
    for (const theme of themes) {
      await chooseTheme(page, theme);
      for (const paper of ["Svijetli", "Tamni"] as const) {
        await choosePaper(page, paper);
        await audit(role + "-" + theme[0] + "-" + paper);
      }
      const settings = await openSettings(page);
      await audit(role + "-" + theme[0] + "-settings");
      await settings.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
      const more = await openMore(page);
      await audit(role + "-" + theme[0] + "-more");
      await more.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
      await lanes.click();
      await expect(lanes).toHaveAttribute("aria-pressed", "true");
      await audit(role + "-" + theme[0] + "-sessions");
      await lanes.click();
    }
    for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
      await page.setViewportSize(viewport);
      await settle(page);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await expect(player(page).getByRole("button", { name: "Pokreni", exact: true }).first()).toBeInViewport();
      await audit(role + "-" + viewport.width);
      await showChanges(page);
      await audit(role + "-" + viewport.width + "-drawer");
      await hideChanges(page);
      await expect(mobileRow(page)).toBeFocused();
    }
    expect(failures, "every theme and viewport must pass all accessibility rules").toEqual([]);
  });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 400, height: 844 }]) for (const theme of themes)
  test("whole player matches between roles in the " + theme[0] + " theme at " + viewport.width, async ({ page }, info) => {
    const shots = new Map<string, Buffer>();
    await page.setViewportSize(viewport);
    for (const role of ["student", "teacher"] as const) {
      const { seen } = await open(page, role, 5);
      await expect.poll(() => seen.summaries).toBeGreaterThan(0);
      await expect(page.locator('[data-key="paste-big"]')).toContainText("više od " + PASTE_THRESHOLD + " znakova");
      // The bar names the work to both, and whose it is to the teacher alone. The line is checked by its text, then taken out of both pictures.
      const named = player(page).locator("[data-work]");
      await expect(named).toHaveText(role === "teacher" ? "Ogledni student, Seminarski rad „Ogledni rad za reprodukciju”" : "Ogledni rad za reprodukciju");
      // Through the style object: the page's Content-Security-Policy takes no inline style sheet.
      await named.evaluate((line) => (line as HTMLElement).style.setProperty("display", "none", "important"));
      {
        await chooseTheme(page, theme);
        await page.evaluate(async () => { await document.fonts.ready; });
        await page.mouse.move(0, 0);
        await settle(page);
        const shot = await player(page).screenshot({ animations: "disabled", caret: "hide" });
        await info.attach("replay-" + role + "-" + viewport.width + "-" + theme[0] + ".png", { body: shot, contentType: "image/png" });
        if (role === "student") shots.set(theme[0], shot);
        else {
          const difference = await pixelDifference(page, shots.get(theme[0])!, shot);
          await info.attach("pixel-difference-" + viewport.width + "-" + theme[0] + ".json", { body: JSON.stringify(difference), contentType: "application/json" });
          expect(difference.alphaChanges).toBe(0);
          expect(difference.maxDelta, "RGB rounding only for " + theme[0]).toBeLessThanOrEqual(6);
          expect(difference.changed, "at most 0.01% edge pixels for " + theme[0]).toBeLessThanOrEqual(Math.floor(difference.width * difference.height * 0.0001));
        }
      }
    }
  });

// e2e/css/jedno-pravilo.spec.ts sees the page with the window closed; the window, its list and its dialogs are held to the same rule here.
// One test for each theme, so that a slow machine does not time out one long test; the checks are the same.
for (const theme of themes) {
  test("one CSS rule per property in the window, its list and its dialogs, " + theme[0], async ({ page }) => {
  await open(page, "student", 3);
  {
    await page.setViewportSize({ width: 1250, height: 900 });
    await chooseTheme(page, theme);
    for (const width of [1250, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await settle(page);
      const check = async (part: string) => expect.soft(await page.evaluate(cssTies), `${part}, ${theme[0]}, ${width} px`).toEqual([]);
      await check("window");
      if (width === 390) {
        await showChanges(page);
        await settle(page);
        await check("list");
        await hideChanges(page);
      } else {
        const compare = player(page).getByRole("button", { name: "Usporedi verzije", exact: true });
        await compare.click();
        await expect(player(page).getByRole("document")).toHaveCount(2);
        await check("compare");
        await compare.click();
        await player(page).locator("[data-open-paragraph]").first().click();
        await expect(page.locator("dialog[open]")).toBeVisible();
        await check("paragraph");
        await page.keyboard.press("Escape");
        await expect(page.locator("dialog[open]")).toHaveCount(0);
      }
      const settings = await openSettings(page);
      await check("settings");
      await settings.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
      const more = await openMore(page);
      await check("more");
      await more.getByRole("button", { name: "Zatvori prozor", exact: true }).click();
    }
  }
  });
}

// Two rules of unequal weight are no tie, so the check above does not see a control that lost its look to the prototype's reset of
// every bare button. The list's controls are read as they are drawn.
test("the list's own controls keep their look over the prototype's reset", async ({ page }) => {
  await open(page, "student", 3);
  const list = player(page).getByRole("complementary");
  const style = (target: ReturnType<typeof list.locator>, names: string[]) =>
    target.evaluate((el, wanted) => wanted.map((name) => getComputedStyle(el).getPropertyValue(name)), names);
  const tab = (name: RegExp) => list.getByRole("tab", { name });
  const border = ["border-bottom-style", "border-bottom-width"];
  expect(await style(tab(/^Promjene/), border)).toEqual(["solid", "2px"]);
  const [chosen, other] = [await style(tab(/^Promjene/), ["border-bottom-color", "color"]), await style(tab(/^Riječi/), ["border-bottom-color", "color"])];
  expect(chosen[0]).not.toBe(other[0]);
  expect(chosen[1]).not.toBe(other[1]);
  expect(await style(list.getByRole("button", { name: /ponovi/i }).first(), ["font-size", "padding-left"])).toEqual(["14px", "11px"]);
  await tab(/^Sesije/).click();
  expect(await style(list.getByRole("tabpanel").getByRole("listitem").first().getByRole("button").first(), ["padding-top", "padding-left"])).toEqual(["11px", "4px"]);
});

for (const role of ["student", "teacher"] as const) {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`${role} ${viewport.width}: says at its own change that steps before it were not received`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const { path } = await serveReplay(page, role, await notReceivedReplay());
      const note = player(page).locator("[data-replay-steps-not-received]");
      for (const at of [2, 3, 4]) {
        await page.goto(path + "?promjena=" + at);
        await expect(player(page).getByText(`Promjena ${at} od 4`, { exact: true }).first()).toBeAttached();
        await showChanges(page);
        if (at !== 3) { await expect(note).toHaveCount(0); continue; }
        await expect(note).toBeVisible();
        await expect(note).toHaveText("Praznina u zapisuDio koraka pisanja prije promjene 3 nije zaprimljen.Tako je javio preglednik pri slanju. Uzrok nepoznat.");
      }
    });
  }
}

test("a break whose cause the browser stated names it instead of saying the cause is unknown", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await notReceivedReplay("offline"));
  await page.goto(path + "?promjena=3");
  await expect(player(page).locator("[data-replay-steps-not-received]")).toHaveText(
    "Praznina u zapisuDio koraka pisanja prije promjene 3 nije zaprimljen.Tako je javio preglednik pri slanju: radilo se bez veze s mrežom.");
});
