// PROC-DODATAK-WORD: pairing a Word document end to end. The student gets a code on the screen "Poveži dokument
// iz Worda", types it into the Ductura pane (with a fake Office.js: nothing loads from Microsoft), the pane sends a
// snapshot with the token, and the student's screen shows the paired link and the record. The institution server is
// faked in memory per test. Invented identifiers, codes and text only.
import AxeBuilder from "@axe-core/playwright";

import { expect, test, type Page } from "./fixtures/test";
import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { me } from "./fixtures/me";

const ID = "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c01";
const CODE = "K7M3-QX9P";
const TOKEN = "IzmisljeniTokenVezeZaProvjeruDodatka_000001";
const LINK_ID = "6b7c8d9e-0f1a-4b2c-8d3e-4f5a6b7c8d01";
const recordIdOf = (n: number) => `7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e${String(n).padStart(2, "0")}`;
const TEXT = "Ogledni seminar o kompostiranju.\rDrugi odlomak.";

const OFFICE_JS_STAND_IN = "window.history.pushState = null; window.history.replaceState = null; window.__officeLoaded = true;";

/** The fake Office.js and Word, installed before the page's own scripts. */
function fakeOffice(text: string) {
  const handlers = new Set<() => void>();
  const w = window as unknown as Record<string, unknown>;
  w.__bodyReads = 0;
  w.__change = () => { for (const h of handlers) h(); };
  w.__setText = (next: string) => { text = next; };
  const event = { add: (h: () => void) => { handlers.add(h); return { context: {}, remove: () => handlers.delete(h) }; } };
  w.Office = {
    onReady: async () => ({ host: "Word" }),
    HostType: { Word: "Word" },
    context: { displayLanguage: "hr-HR", document: { url: "https://izmisljeno.example/Seminar.docx" }, requirements: { isSetSupported: () => true } },
  };
  w.Word = {
    run: async (...args: unknown[]) => {
      const batch = args[args.length - 1] as (c: unknown) => Promise<unknown>;
      const body = { text: "", load: () => { w.__bodyReads = (w.__bodyReads as number) + 1; body.text = text; } };
      return batch({ document: { body, onParagraphAdded: event, onParagraphChanged: event, onParagraphDeleted: event }, sync: async () => undefined });
    },
  };
}

type Link = { linkId: string; state: string; source: string | null; codeExpiresAt: string; createdAt: string; pairedAt: string | null; revokedAt: string | null };
type Rec = { recordId: string; linkId: string; kind: "snapshot"; trigger: "interval"; characters: number; source: "addin_word"; receivedAt: string; text: string };

/** The institution server's add-in routes, in memory (addin-link-v1), shared by every page that installs them. */
function fakeAddinServer() {
  const state = { link: null as Link | null, records: [] as Rec[], posts: [] as { authorization: string | undefined; body: unknown }[] };
  return { state, install: (page: Page) => install(page, state) };
}

type State = ReturnType<typeof fakeAddinServer>["state"];

async function install(page: Page, state: State) {
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" } }) }));
  await page.route(`**/api/v1/student/assignments/${ID}/addin-link`, async (route) => {
    const method = route.request().method();
    if (method === "POST") {
      state.link = { linkId: LINK_ID, state: "pending", source: null, codeExpiresAt: "2099-12-13T10:10:00.000Z", createdAt: "2026-12-13T10:00:00.000Z", pairedAt: null, revokedAt: null };
      return route.fulfill({ status: 201, json: { code: CODE.replace("-", ""), link: state.link } });
    }
    if (method === "DELETE") {
      if (state.link === null || route.request().headers()["ductura-expected-link-id"] !== state.link.linkId)
        return route.fulfill({ status: 404, json: { code: "not_found" } });
      const ended = { ...state.link, state: "revoked", revokedAt: "2026-12-13T11:00:00.000Z" };
      state.link = null;
      return route.fulfill({ json: { link: ended } });
    }
    const records = state.records.map(({ text: _, ...rest }) => rest);
    return route.fulfill({ headers: { "Ductura-Link-Guard": "1" }, json: { link: state.link, records, recordCount: records.length } });
  });
  await page.route(`**/api/v1/student/assignments/${ID}/addin-records/*`, (route) => {
    const id = new URL(route.request().url()).pathname.split("/").pop();
    const record = state.records.find((r) => r.recordId === id);
    return record === undefined ? route.fulfill({ status: 404, json: { code: "not_found" } }) : route.fulfill({ json: record });
  });
  await page.route("**/api/v1/addin/pair", (route) => {
    const body = route.request().postDataJSON() as { code: string; application: string };
    if (state.link?.state !== "pending" || body.code !== CODE.replace("-", "") || body.application !== "word") {
      return route.fulfill({ status: 404, json: { code: "not_found" } });
    }
    state.link = { ...state.link, state: "paired", source: "addin_word", pairedAt: "2026-12-13T10:02:00.000Z" };
    return route.fulfill({ json: { token: TOKEN, linkId: LINK_ID, assignmentId: ID, source: "addin_word" } });
  });
  await page.route("**/api/v1/addin/records", (route) => {
    const authorization = route.request().headers().authorization;
    const body = route.request().postDataJSON() as { kind: string; text: string };
    state.posts.push({ authorization, body });
    if (authorization !== `Bearer ${TOKEN}` || state.link?.state !== "paired") return route.fulfill({ status: 401, json: { code: "unauthorized" } });
    const record: Rec = { recordId: recordIdOf(state.records.length + 1), linkId: LINK_ID, kind: "snapshot", trigger: "interval", characters: [...body.text].length, source: "addin_word", receivedAt: "2026-12-13T10:02:01.000Z", text: body.text };
    state.records.unshift(record);
    return route.fulfill({ status: 201, json: { recordId: record.recordId, source: "addin_word", receivedAt: record.receivedAt } });
  });
  // Office.js itself never loads in the test: the fake above stands in for it. Like the real one, the stand-in
  // nulls the History API that Next's router calls, so the page must give it back.
  await page.route("https://appsforoffice.microsoft.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: OFFICE_JS_STAND_IN }));
}

test("pairs a Word document by code, records a snapshot with the token, and the student sees it; ending stops sending", async ({ page, context }) => {
  const { state: server, install: on } = fakeAddinServer();
  await on(page);

  // The notice of the assignment leads here; the screen itself shows no code before the server's answer.
  await page.goto(`/aplikacija/student/zadatak/${ID}/dokument-iz-worda`);
  await expect(page.getByRole("heading", { name: "Poveži dokument iz Worda", level: 1 })).toBeVisible();
  await expect(page.getByTestId("addin-state")).toHaveText("Nijedan dokument nije povezan.");
  await expect(page.getByTestId("addin-code")).toHaveCount(0);
  await page.getByRole("button", { name: "Prikaži kod za povezivanje" }).click();
  await expect(page.getByTestId("addin-code")).toHaveText(CODE);
  const code = (await page.getByTestId("addin-code").textContent()) ?? "";

  // The pane in Word: same origin, its own page, no session needed.
  const pane = await context.newPage();
  await on(pane);
  await pane.addInitScript(fakeOffice, TEXT);
  const response = await pane.goto("/aplikacija/dodatak-word");
  expect(response?.headers()["content-security-policy"]).toMatch(/frame-ancestors 'self' https:\/\/\*\.officeapps\.live\.com/);
  await expect(pane.getByRole("heading", { name: "Ductura", level: 1 })).toBeVisible();
  await expect(pane.getByTestId("recording-sign")).toHaveCount(0);
  // The stand-in of Office.js ran and the History API is back for Next's router.
  expect(await pane.evaluate(() => [(window as unknown as { __officeLoaded?: boolean }).__officeLoaded, typeof history.pushState, typeof history.replaceState])).toEqual([true, "function", "function"]);

  // A mistyped code never leaves the pane.
  await pane.getByLabel("Kod iz Ducture").fill("K7M3");
  await pane.getByRole("button", { name: "Poveži dokument" }).click();
  await expect(pane.getByRole("alert").filter({ hasText: "Kod ima 8 znakova" })).toHaveText("Kod ima 8 znakova, slova i brojke. Provjerite ga i upišite ponovno.");
  expect(server.posts).toEqual([]);

  await pane.getByLabel("Kod iz Ducture").fill(code.toLowerCase());
  await pane.getByRole("button", { name: "Poveži dokument" }).click();
  await expect(pane.getByTestId("recording-sign")).toContainText("Ductura bilježi ovaj dokument");
  await expect(pane.getByTestId("sent-entry")).toHaveCount(1);
  expect(server.posts).toEqual([{ authorization: `Bearer ${TOKEN}`, body: { kind: "snapshot", trigger: "interval", text: "Ogledni seminar o kompostiranju.\nDrugi odlomak." } }]);
  // Only the body of this document was read, once.
  expect(await pane.evaluate(() => (window as unknown as { __bodyReads: number }).__bodyReads)).toBe(1);

  const axe = await new AxeBuilder({ page: pane }).withTags(WCAG_TAGS).analyze();
  expect(axe.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);

  // Back in Ductura: the screen reads the link again while the code is shown and drops the code once paired.
  await expect(page.getByTestId("addin-state")).toContainText("Povezan je dokument iz programa Word", { timeout: 15_000 });
  await expect(page.getByTestId("addin-code")).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "Dodatak za Word, izvan Ducture" })).toBeVisible();
  await page.getByRole("button", { name: /^Prikaži tekst snimke od / }).click();
  await expect(page.getByTestId("addin-text")).toHaveText("Ogledni seminar o kompostiranju.\nDrugi odlomak.");

  // Ending in the pane: the sign goes and nothing more is sent.
  await pane.getByRole("button", { name: "Prekini vezu" }).click();
  await pane.getByRole("dialog").getByRole("button", { name: "Prekini vezu" }).click();
  await expect(pane.getByTestId("recording-sign")).toHaveCount(0);
  await expect(pane.getByText("Veza je prekinuta. Ništa se više ne šalje.")).toBeVisible();
  await pane.evaluate(() => { const w = window as unknown as { __setText(t: string): void; __change(): void }; w.__setText("Poslije prekida."); w.__change(); });
  expect(server.posts).toHaveLength(1);
});

test("the student ends the link in Ductura after a confirmation; the pane's next snapshot gets 401 and says so", async ({ page, context }) => {
  const { state: server, install: on } = fakeAddinServer();
  await on(page);
  await page.goto(`/aplikacija/student/zadatak/${ID}/dokument-iz-worda`);
  await page.getByRole("button", { name: "Prikaži kod za povezivanje" }).click();
  const code = (await page.getByTestId("addin-code").textContent()) ?? "";
  const pane = await context.newPage();
  await on(pane);
  await pane.addInitScript(fakeOffice, TEXT);
  // Fake time flows as real time until the test fast-forwards it past the two-minute interval.
  await pane.clock.install();
  await pane.goto("/aplikacija/dodatak-word");
  await pane.getByLabel("Kod iz Ducture").fill(code);
  await pane.getByRole("button", { name: "Poveži dokument" }).click();
  await expect(pane.getByTestId("sent-entry")).toHaveCount(1);

  await page.reload();
  await page.getByRole("button", { name: "Prekini vezu" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Da, prekini vezu" }).click();
  await expect(page.getByText("Veza je prekinuta.", { exact: true })).toBeVisible();
  await expect(page.getByTestId("addin-state")).toHaveText("Nijedan dokument nije povezan.");
  // Received records stay readable.
  await expect(page.getByRole("cell", { name: "Dodatak za Word, izvan Ducture" })).toBeVisible();

  // The pane's next snapshot (after the 10 s gap the server keeps) gets 401 and forgets the link.
  await pane.evaluate(() => { const w = window as unknown as { __setText(t: string): void; __change(): void }; w.__setText("Nova rečenica."); w.__change(); });
  await pane.clock.runFor(130_000);
  await expect(pane.getByText("Veza je prekinuta u Ducturi. Ništa se više ne šalje.")).toBeVisible();
  expect(server.posts.at(-1)?.body).toMatchObject({ text: "Nova rečenica." });
});

test("outside Word the pane says it works only in Word, and passes axe", async ({ page }) => {
  await page.route("https://appsforoffice.microsoft.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/aplikacija/dodatak-word");
  await expect(page.getByRole("heading", { name: "Ova ploča radi samo u Wordu" })).toBeVisible();
  await expect(page.getByLabel("Kod iz Ducture")).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(axe.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => v.id)).toEqual([]);
});
