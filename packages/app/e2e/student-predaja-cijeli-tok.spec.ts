// ARH-G5: the parts of the old e2e/predaja-val3.spec.js that no spec of the new screens covered:
// the first confirmation of the declaration is the server's own answer, the submission waits for a
// connection, and the receipt survives a reload with its fingerprint ready for the clipboard.
// The server is the VIZ "puno" scenario over the contract's vectors; all data is invented.
import { axe, setTheme, settle } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const STEPS = `/aplikacija/student/radni-prostor/${T1}/predaja`;
const FORM = { formId: "test-izjava", formVersion: 1, formSha256: "a".repeat(64) };
/** A declaration the student has filled in and not confirmed yet. */
const DRAFT = {
  submitted: false, currentRevision: REVIZIJA_T1, version: 1, formText: "Ogledni obrazac.",
  currentForm: { ...FORM, text: "Ogledni obrazac." }, declarationSha256: null, uploads: [],
  state: "draft", payload: null,
  draft: {
    baseVersion: 1, revision: REVIZIJA_T1, form: FORM, ownWork: { confirmed: false }, humanHelp: { received: false, entries: [] },
    ai: { use: "not_used", declaredTools: [], attachments: [], externalAttachmentIds: [] }, confirm: false,
  },
};

type Write = { method: string; path: string; body: any };

/** The student's server; with `draft` the declaration is unconfirmed until the page's own write is let through. */
async function student(page: Page, { draft = false } = {}) {
  const server = generatedServer("puno");
  const writes: Write[] = [];
  let unconfirmed = draft;
  let refuse: { status: number; code: string } | null = null;
  let submitted = false;
  let release = () => {};
  let held: Promise<void> | null = null;
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const answer = (method = req.method()) => {
      const result = server.answer("student", method, path, method === req.method() ? req.postData() : null);
      if (result === "hang") return undefined;
      if (method === "POST" && path.endsWith("/submission/v4") && result.status === 200) submitted = true;
      return route.fulfill(result);
    };
    if (req.method() !== "GET") writes.push({ method: req.method(), path, body: req.postDataJSON() });
    if (path.endsWith("/declaration-v3")) {
      if (req.method() === "PUT") {
        await held;
        if (refuse) return route.fulfill({ status: refuse.status, json: { code: refuse.code } });
        unconfirmed = false;
        // The write answers with the same state the next read gives.
        return answer("GET");
      }
      if (unconfirmed) return route.fulfill({ json: DRAFT });
    }
    // The scenario's work list is fixed; after a submission the server gives the work as submitted.
    if (submitted && req.method() === "GET" && path.endsWith("/student/assignment-work")) {
      return route.fulfill({ json: { assignments: [{ assignmentId: T1, workState: "submitted" }] } });
    }
    if (draft && req.method() === "GET" && path.endsWith("/assistant-conversations")) {
      return route.fulfill({ json: { assignmentId: T1, conversations: [] } });
    }
    return answer();
  });
  return {
    writes,
    sent: (method: string, ending: string) => writes.filter((w) => w.method === method && w.path.endsWith(ending)),
    refuse: (value: { status: number; code: string } | null) => { refuse = value; },
    hold: () => { held = new Promise((resolve) => { release = () => { held = null; resolve(); }; }); },
    release: () => release(),
  };
}

const main = (page: Page) => page.locator("main");
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });

test.describe("izjava: prva potvrda", () => {
  test("nothing goes on until the server has kept the confirmation, and one click sends one write", async ({ page }, info) => {
    const server = await student(page, { draft: true });
    await page.goto(`${STEPS}/izjava`);
    const box = main(page).getByRole("checkbox", { name: "Potvrđujem izjavu" });
    await expect(box).toBeEnabled();
    await expect(box).not.toBeChecked();
    const next = button(page, "Dalje");
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await expect(next).toHaveAccessibleDescription("Dalje je moguće kad potvrdite izjavu.");
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${STEPS}/izjava$`));
    await settle(page);
    await axe(page, info, "izjava-nepotvrdena-dark");
    await setTheme(page, "light");
    await axe(page, info, "izjava-nepotvrdena-light");

    server.hold();
    await box.focus();
    await page.keyboard.press("Space");
    await expect(main(page).getByText("Spremam potvrdu izjave na poslužitelj…")).toBeVisible();
    await expect(box).not.toBeChecked();
    await expect(next).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Space");
    server.release();

    await expect(main(page).getByText("Potvrda izjave je spremljena na poslužitelju.", { exact: false })).toBeVisible();
    await expect(box).toBeChecked();
    await expect(box).toBeFocused();
    const sent = server.sent("PUT", "/declaration-v3");
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatchObject({ ownWork: { confirmed: true }, ai: { use: "not_used" }, confirm: true });

    await expect(next).not.toHaveAttribute("aria-disabled", "true");
    await next.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${STEPS}/pregled(\\?|$)`));
  });

  // An answer that settles nothing (503) is not called a failed save; a refusal (422) is called one.
  for (const [name, answer, message] of [
    ["whose outcome is unknown", { status: 503, code: "unavailable" }, "Nije potvrđeno je li potvrda spremljena na poslužitelju. Osvježite stranicu i provjerite prije nego što pokušate ponovno."],
    ["the server did not accept", { status: 422, code: "invalid_input" }, "Poslužitelj nije prihvatio potvrdu. Provjerite izjavu i pokušajte ponovno."],
  ] as const) test(`a confirmation ${name} is said so, stays unconfirmed, and can be tried again`, async ({ page }) => {
    const server = await student(page, { draft: true });
    server.refuse(answer);
    await page.goto(`${STEPS}/izjava`);
    const box = main(page).getByRole("checkbox", { name: "Potvrđujem izjavu" });
    await box.click();
    await expect(main(page).getByRole("alert").filter({ hasText: /\S/ })).toHaveText(message);
    await expect(box).not.toBeChecked();
    await expect(button(page, "Dalje")).toHaveAttribute("aria-disabled", "true");

    server.refuse(null);
    await box.click();
    await expect(box).toBeChecked();
    await expect(button(page, "Dalje")).not.toHaveAttribute("aria-disabled", "true");
  });
});

test("without a connection nothing is submitted; back online the submission works", async ({ page, context }, info) => {
  const server = await student(page);
  await page.goto(`${STEPS}/slanje`);
  const submit = button(page, "Predaj rad");
  await expect(submit).not.toHaveAttribute("aria-disabled", "true");

  await context.setOffline(true);
  const reason = "Nema veze s poslužiteljem. Predaja traži vezu; tekst je spremljen na uređaju i šalje se čim se veza vrati.";
  await expect(main(page).getByRole("status").filter({ hasText: reason })).toBeVisible();
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await expect(submit).toHaveAccessibleDescription(reason);
  await settle(page);
  await axe(page, info, "slanje-bez-veze");
  await submit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText(/^Predano/)).toHaveCount(0);
  expect(server.sent("POST", "/submission/v4")).toHaveLength(0);

  await context.setOffline(false);
  await expect(submit).not.toHaveAttribute("aria-disabled", "true");
  await submit.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Predati rad?" })).toBeVisible();
});

test("the receipt opens again after a reload, and its whole fingerprint goes to the clipboard", async ({ page, context }, info) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await student(page);
  await page.goto(`${STEPS}/slanje`);
  await button(page, "Predaj rad").click();
  const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/submission/v4"));
  await page.getByRole("dialog", { name: "Predati rad?" }).getByRole("button", { name: "Predaj rad" }).click();
  const { receipt } = await (await answered).json();
  expect(receipt.payload).toMatchObject({ documentId: DOKUMENT_T1, revision: REVIZIJA_T1 });

  const shown = async () => {
    await expect(page).toHaveURL(new RegExp(`${STEPS}/potvrda$`));
    await expect(main(page).getByText("Predano 5. 11. 2026. u 23:59").first()).toBeVisible();
    await expect(main(page).getByText(`Verzija teksta: V${REVIZIJA_T1}`)).toBeVisible();
  };
  const copied = async () => {
    await page.evaluate(() => navigator.clipboard.writeText(""));
    await button(page, "Otisak u međuspremnik").click();
    await expect(page.getByText("Otisak je u međuspremniku (64 znaka, bez razmaka).")).toBeVisible();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  await shown();
  const fingerprint = await copied();
  expect(fingerprint).toMatch(/^[0-9a-f]{64}$/);
  expect(fingerprint).toBe(receipt.payload.artifactSha256);

  await page.reload();
  await shown();
  expect(await copied()).toBe(fingerprint);
  await settle(page);
  await axe(page, info, "potvrda-nakon-osvjezavanja");

  // The address of the submission itself leads a submitted work to its receipt.
  await page.goto(STEPS);
  await shown();
});
