// ED-POB-08, IDE-P6, ED-STUD-KONTROLE-IMENA: every window of the editor fits without sideways scrolling and every
// control in it has a name, at 400 px (targets at least 44 × 44 px) and at 200% desktop zoom (640 CSS px).
// Invented VIZ work.
import { T1 } from "../test-fakes/viz-scenariji";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

async function openWork(page: Page) {
  const fake = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const response = fake.answer("student", req.method(), new URL(req.url()).pathname, req.postData());
    if (response !== "hang") return route.fulfill(response);
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await settle(page);
}

/** What does not fit in the open windows: sideways scrolling, a window past the edge, a nameless control and,
 * for a finger, a target under 44 px. */
const faults = (page: Page, touch: boolean) => page.evaluate((touch) => [...document.querySelectorAll<HTMLElement>("dialog[open],[role=dialog]")]
  .filter((d) => d.checkVisibility()).flatMap((d) => {
    const name = (e: Element) => `${e.tagName.toLowerCase()}.${String(e.className).split(" ")[0]}`;
    const box = d.getBoundingClientRect();
    const out = [d, ...d.querySelectorAll<HTMLElement>("*")]
      .filter((e) => e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && /auto|scroll/u.test(getComputedStyle(e).overflowX))
      .map((e) => `scrolls sideways: ${name(e)}`);
    if (box.left < -1 || box.right > innerWidth + 1) out.push(`past the edge: ${name(d)}`);
    for (const el of d.querySelectorAll<HTMLElement>("button,a[href],input:not([type=hidden]),select,textarea,summary")) {
      // The hidden field that only carries a value for the form is not a control.
      if (el.closest('[aria-hidden="true"],[inert]') || !el.checkVisibility()) continue;
      const hit = el.matches("input[type=checkbox],input[type=radio]") ? el.closest("label") ?? el : el;
      const r = hit.getBoundingClientRect();
      if (r.width <= 1) continue;
      const named = [el.getAttribute("aria-label"), el.getAttribute("aria-labelledby"), ...[...((el as HTMLInputElement).labels ?? [])].map((l) => l.textContent),
        el.tagName === "SELECT" ? null : el.textContent, el.getAttribute("title"), el.getAttribute("placeholder")].some((text) => text?.trim());
      if (!named) out.push(`no name: ${name(el)}`);
      if (!touch || (el.tagName === "A" && getComputedStyle(el).display === "inline")) continue;
      if (r.width < 43.5 || r.height < 43.5) out.push(`${Math.round(r.width)}x${Math.round(r.height)} ${name(el)}`);
    }
    return out;
  }), touch);

// One command for each window behind "Svi alati".
const COMMANDS = [
  "Navod", "Formula", "Formula unutar retka", "Kemijska formula", "Znakovi", "Marker", "Unakrsna uputnica",
  "Novo poglavlje", "Naslovnica", "Dijelovi rada", "Sadržaj", "Uvezi Word ili tekst", "Uvoz postojećeg teksta",
  "Redoslijed poglavlja", "Struktura", "Varijante odlomka", "Stil i poravnanje", "Pretvori retke u tablicu",
  "Novi izvor", "Traži izvor", "Uvoz izvora", "Uskladi literaturu", "Stil citiranja", "Izvori",
  "Popis pojava i zamjena", "Mjesta za dopunu", "Vlastite fraze", "Smjernice za pisanje", "Lekta",
  "Zahtjevi fakulteta i nastavnika", "Statistika rada", "Duljina rečenica", "Česti pojmovi", "Prijelazi u tekstu",
  "Prve rečenice", "Izmjene od zadnje predaje", "Usporedi predaje", "Povijest rada", "Plan dorade",
  "Zapisnici konzultacija", "Što vidi mentor?", "Predaja rada", "Izvoz rada", "Ispis i PDF", "Oblik stranice",
  "Priprema za obranu", "Prikaz i čitanje", "Prilagodi panele", "Prilagodi alate", "Prečaci", "Moje bilješke",
  "Oznake", "Spremi isječak", "Vrijeme za pisanje", "Sesija pisanja: započni", "Podaci o radu",
];

const SCREENS = [
  { label: "400 px", touch: true, use: { viewport: { width: 400, height: 844 }, hasTouch: true, isMobile: true } },
  // IDE-P6: at 200% zoom a 1280 px desktop exposes 640 CSS px, with two device pixels each.
  { label: "200% zoom", touch: false, use: { viewport: { width: 640, height: 480 }, deviceScaleFactor: 2 } },
];

for (const { label, touch, use } of SCREENS) {
  test.describe(label, () => {
    test.use(use);
    for (const command of COMMANDS) {
      test(`${label}: the window of "${command}" fits`, async ({ page }) => {
        await openWork(page);
        await page.getByRole("button", { name: "Svi alati i naredbe" }).click();
        await page.getByRole("option", { name: command, exact: true }).first().click();
        const window = page.locator("dialog[open]:visible, [role=dialog]:visible").last();
        await expect(window).toBeVisible();
        // A phone shows what the command does first, with the button that does it.
        const palette = page.getByRole("button", { name: /Svi alati$/u });
        if (await palette.isVisible()) await page.locator("dialog[open] button:visible").last().click();
        await expect(palette).toBeHidden();
        await expect(window).toBeVisible();
        await settle(page);
        if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/d-${label[0]}-${command.split(" ")[0]}.png` });
        expect(await faults(page, touch)).toEqual([]);
      });
    }
  });
}
