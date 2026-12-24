import { axe, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { annotatedReplay, interruptedReplay, serveReplay, FIRST_PART, OWN_TEXT, SECOND_PART,
  SESSION_TAG, PASTE_THRESHOLD, type ReplayRole } from "./fixtures/replay-annotations";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", locale: "hr-HR", timezoneId: "Europe/Zagreb" });
/* Chromium repaints only what changed, so an antialiased rounded corner keeps traces of how the page got there
   (load order, timing), whatever the role. Painting whole tiles makes equal pages equal, pixel for pixel. */
test.use({ launchOptions: { args: ["--disable-partial-raster"] } });

const palettes = [
  ["graphite", "Grafit i zlato"],
  ["studio", "Studio I"],
  ["studio-ii", "Studio II"],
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

async function showChanges(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) <= 900) {
    const close = player(page).getByRole("button", { name: "Zatvori tijek pisanja", exact: true });
    if (!await close.isVisible()) await player(page).getByRole("button", { name: "Otvori tijek pisanja", exact: true }).click();
  }
}

async function hideChanges(page: Page) {
  const close = player(page).getByRole("button", { name: "Zatvori tijek pisanja", exact: true });
  if (await close.isVisible()) await close.click();
}

async function choosePalette(page: Page, palette: (typeof palettes)[number]) {
  await player(page).getByRole("button", { name: "Izgled teksta", exact: true }).click();
  const look = player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true });
  await look.getByRole("group", { name: "Tema", exact: true }).getByRole("button", { name: palette[1], exact: true }).click();
  await look.getByRole("button", { name: "Zatvori", exact: true }).click();
  await expect(player(page)).toHaveAttribute("data-palette", palette[0]);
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
      await player(page).getByRole("button", { name: "Jedna promjena naprijed", exact: true }).click();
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
      await player(page).getByRole("button", { name: "Jedna promjena naprijed", exact: true }).click();
      await showChanges(page);
      await expect(current(page)).not.toContainText("Prihvaćen prijedlog");
      await expect(current(page)).not.toContainText("Vraćena verzija");
    });
  }

  for (const mode of ["tampered", "foreign"] as const) {
    test(role + ": " + mode + " record never renders a partial replay", async ({ page }) => {
      const served = await serveReplay(page, role, await annotatedReplay(), mode);
      await page.goto(served.path + "?promjena=2");
      await expect(page.getByRole("main").getByRole("alert").filter({ hasText: role === "student" ? /Reprodukcija/ : /Promjene rada/ })).toBeVisible();
      await expect(player(page)).toHaveCount(0);
      await expect(page.getByText(OWN_TEXT, { exact: false })).toHaveCount(0);
      expect(served.seen.pages).toEqual(mode === "tampered" ? [0, 2] : [0]);
      expect(served.seen.summaries).toBe(0);
    });
  }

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
    await choosePalette(page, palettes[2]);
    await player(page).getByRole("button", { name: "Izgled teksta", exact: true }).click();
    const look = player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true });
    await look.getByRole("button", { name: "Svijetli", exact: true }).click();
    await look.getByRole("button", { name: "Zatvori", exact: true }).click();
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

  test(role + ": palette persists with existing frame and zoom preferences", async ({ page }) => {
    const { seen } = await open(page, role, 5);
    await expect.poll(() => seen.summaries).toBe(1);
    await expect(page.locator('[data-key="paste-big"]')).toContainText("više od " + PASTE_THRESHOLD + " znakova");
    await choosePalette(page, palettes[2]);
    const pasted = player(page).getByRole("document").locator('[data-origin="pasted"]').first();
    await expect(pasted).toHaveCSS("background-color", "rgb(255, 227, 163)");
    await player(page).getByRole("button", { name: "Izgled teksta", exact: true }).click();
    const look = player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true });
    await look.getByRole("button", { name: "Tamni", exact: true }).click();
    await expect(pasted).toHaveCSS("background-color", "rgb(93, 79, 48)");
    await expect(pasted).toHaveCSS("color", "rgb(234, 205, 144)");
    await look.getByRole("button", { name: "Papir", exact: true }).click();
    await look.getByRole("button", { name: "Svijetli", exact: true }).click();
    await look.getByRole("button", { name: "115 %", exact: true }).click();
    await look.getByRole("button", { name: "Zatvori", exact: true }).click();
    await page.reload();
    await expect(player(page)).toHaveAttribute("data-palette", "studio-ii");
    await player(page).getByRole("button", { name: "Izgled teksta", exact: true }).click();
    const restored = player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true });
    for (const name of ["Studio II", "Svijetli", "115 %"]) await expect(restored.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ductura.replay.display") ?? "{}"));
    expect(stored).toEqual({ frame: "light", zoom: 1.15, palette: "studio-ii" });
  });

  test(role + ": all palettes retain accessible controls on desktop and rotated phone", async ({ page }, info) => {
    test.setTimeout(120_000);
    const failures: { label: string; error: string }[] = [];
    const audit = async (label: string) => {
      try { await axe(page, info, label, { singleDocument: true }); }
      catch (error) { failures.push({ label, error: error instanceof Error ? error.message : String(error) }); }
    };
    await open(page, role, 3);
    for (const palette of palettes) {
      await choosePalette(page, palette);
      await audit(role + "-" + palette[0]);
      await player(page).getByRole("button", { name: "Izgled teksta", exact: true }).click();
      const look = player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true });
      await look.getByRole("button", { name: "Svijetli", exact: true }).click();
      await look.getByRole("button", { name: "Zatvori", exact: true }).click();
      await settle(page);
      await audit(role + "-" + palette[0] + "-light");
      await player(page).getByRole("button", { name: "Izgled teksta", exact: true }).click();
      await player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true }).getByRole("button", { name: "Grafit", exact: true }).click();
      await player(page).getByRole("dialog", { name: "Izgled prikaza", exact: true }).getByRole("button", { name: "Zatvori", exact: true }).click();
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
      await expect(player(page).getByRole("button", { name: "Otvori tijek pisanja", exact: true })).toBeFocused();
    }
    expect(failures, "every palette and viewport must pass all accessibility rules").toEqual([]);
  });
}

for (const viewport of [{ width: 1440, height: 900 }, { width: 400, height: 844 }]) {
  test("whole player matches between roles in all three palettes at " + viewport.width, async ({ page }, info) => {
    const shots = new Map<string, Buffer>();
    await page.setViewportSize(viewport);
    for (const role of ["student", "teacher"] as const) {
      const { seen } = await open(page, role, 5);
      await expect.poll(() => seen.summaries).toBeGreaterThan(0);
      await expect(page.locator('[data-key="paste-big"]')).toContainText("više od " + PASTE_THRESHOLD + " znakova");
      for (const palette of palettes) {
        await choosePalette(page, palette);
        await page.evaluate(async () => { await document.fonts.ready; });
        await page.mouse.move(0, 0);
        await settle(page);
        const shot = await player(page).screenshot({ animations: "disabled", caret: "hide" });
        await info.attach("replay-" + role + "-" + viewport.width + "-" + palette[0] + ".png", { body: shot, contentType: "image/png" });
        if (role === "student") shots.set(palette[0], shot);
        else {
          const difference = await pixelDifference(page, shots.get(palette[0])!, shot);
          await info.attach("pixel-difference-" + viewport.width + "-" + palette[0] + ".json", { body: JSON.stringify(difference), contentType: "application/json" });
          expect(difference.alphaChanges).toBe(0);
          expect(difference.maxDelta, "RGB rounding only for " + palette[0]).toBeLessThanOrEqual(6);
          expect(difference.changed, "at most 0.01% edge pixels for " + palette[0]).toBeLessThanOrEqual(Math.floor(difference.width * difference.height * 0.0001));
        }
      }
    }
  });
}
