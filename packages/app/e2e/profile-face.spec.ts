// WEB-POSTAVKE-PROFIL: /profil over a fake institution server (page.route). The state and the picture are kept through
// profile.presence.* and me.profile-photo.*; the avatar of the shell shows them at once. Invented people only.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];
const ME = me({ roles: ["student"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet za testove" } });
const HASH = "d".repeat(64);
// A 1x1 PNG: the bytes the fake "server" hands back for the picture's address.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOQ1zT+DwACYQF7Sm4kEQAAAABJRU5ErkJggg==", "base64");

type Fake = { status: string | null; photo: boolean; puts: string[]; uploads: number; deletes: number; failPresence?: number };

async function fakeServer(page: Page, fake: Fake) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(ME) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [] } }));
  await page.route("**/api/v1/profile/interface-locale", (route) => route.fulfill({ json: { locale: null } }));
  await page.route("**/api/v1/profile/presence", async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postData() ?? "";
      fake.puts.push(body);
      if (fake.failPresence !== undefined) return route.fulfill({ status: fake.failPresence, contentType: "application/json", body: JSON.stringify({ error: fake.failPresence === 503 ? "unavailable" : "forbidden" }) });
      fake.status = (JSON.parse(body) as { status: string | null }).status;
    }
    return route.fulfill({ json: { status: fake.status } });
  });
  const photoBody = () => ({ photo: fake.photo ? { url: `/api/v1/me/profile-photo/${HASH}`, mediaType: "image/png", width: 1, height: 1, sha256: HASH, bytes: PNG.length, updatedAt: "2026-12-01T10:00:00.000Z" } : null });
  await page.route("**/api/v1/me/profile-photo", async (route) => {
    const method = route.request().method();
    if (method === "PUT") {
      fake.uploads += 1;
      fake.photo = true;
    }
    if (method === "DELETE") {
      fake.deletes += 1;
      fake.photo = false;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: photoBody() });
  });
  await page.route(`**/api/v1/me/profile-photo/${HASH}`, (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }));
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(results.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);
}

test("the state is kept on the server and lights the avatar of the shell", async ({ page }) => {
  const fake: Fake = { status: null, photo: false, puts: [], uploads: 0, deletes: 0 };
  await fakeServer(page, fake);
  await page.goto("/aplikacija/profil");
  await expect(page.getByLabel("Moje stanje")).toHaveValue("none");
  await axe(page);
  await page.getByLabel("Moje stanje").selectOption("busy");
  await page.getByRole("button", { name: "Spremi stanje" }).click();
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: "Stanje je spremljeno na poslužitelju." })).toBeVisible();
  expect(fake.puts).toEqual(['{"status":"busy"}']);
  // The avatar names the state for assistive technology ("…, Zauzet(a)").
  await expect(page.locator("aside").getByText(/Zauzet\(a\)/).first()).toBeAttached();
  await page.reload();
  await expect(page.getByLabel("Moje stanje")).toHaveValue("busy");
});

test("a state the server refuses is not shown as saved", async ({ page }) => {
  const fake: Fake = { status: null, photo: false, puts: [], uploads: 0, deletes: 0, failPresence: 403 };
  await fakeServer(page, fake);
  await page.goto("/aplikacija/profil");
  await page.getByLabel("Moje stanje").selectOption("away");
  await page.getByRole("button", { name: "Spremi stanje" }).click();
  await expect(page.getByRole("main").getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Stanje nije spremljeno na poslužitelju. Pokušajte ponovno.");
  await expect(page.getByText("Stanje je spremljeno na poslužitelju.")).toHaveCount(0);
});

test("a state the server gave no usable answer for is shown as unconfirmed", async ({ page }) => {
  const fake: Fake = { status: null, photo: false, puts: [], uploads: 0, deletes: 0, failPresence: 503 };
  await fakeServer(page, fake);
  await page.goto("/aplikacija/profil");
  await page.getByLabel("Moje stanje").selectOption("away");
  await page.getByRole("button", { name: "Spremi stanje" }).click();
  await expect(page.getByRole("main").getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Nije potvrđeno je li stanje spremljeno na poslužitelju. Osvježite stranicu i provjerite.");
  await expect(page.getByText("Stanje je spremljeno na poslužitelju.")).toHaveCount(0);
});

test("the picture is uploaded, shown in the avatar and removed", async ({ page }) => {
  const fake: Fake = { status: null, photo: false, puts: [], uploads: 0, deletes: 0 };
  await fakeServer(page, fake);
  await page.goto("/aplikacija/profil");
  await expect(page.getByText("Nemate sliku profila.")).toBeVisible();
  await page.getByLabel("Nova slika").setInputFiles({ name: "slika.png", mimeType: "image/png", buffer: PNG });
  await page.getByRole("button", { name: "Spremi sliku" }).click();
  await expect(page.getByRole("main").getByRole("img", { name: "Vaša slika profila" })).toBeVisible();
  expect(fake.uploads).toBe(1);
  await expect(page.locator(`aside img[src$="${HASH}"]`).first()).toBeAttached();
  await axe(page);
  await page.getByRole("button", { name: "Ukloni sliku" }).click();
  await expect(page.getByText("Slika profila je uklonjena.")).toBeVisible();
  expect(fake.deletes).toBe(1);
  await expect(page.locator(`aside img[src$="${HASH}"]`)).toHaveCount(0);
});

test("a file that is not a PNG or JPEG never leaves the browser", async ({ page }) => {
  const fake: Fake = { status: null, photo: false, puts: [], uploads: 0, deletes: 0 };
  await fakeServer(page, fake);
  await page.goto("/aplikacija/profil");
  await page.getByLabel("Nova slika").setInputFiles({ name: "x.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") });
  await expect(page.getByRole("main").getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Odaberite PNG ili JPEG sliku.");
  await expect(page.getByRole("button", { name: "Spremi sliku" })).toBeDisabled();
  expect(fake.uploads).toBe(0);
});
