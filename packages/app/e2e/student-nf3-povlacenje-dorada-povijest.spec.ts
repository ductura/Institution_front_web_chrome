// WEB-NF3-NAKON (NF-3 PR-13 to PR-16): the withdrawal with its reason, deadline and next step; the note
// beside a submitted declaration; "Moje predaje"; the request for revision on the steps. The server is
// the VIZ "puno" scenario over the contract's vectors, with a few answers set per test; every person,
// text and identifier is invented.
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1, T3 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

type Answers = {
  withdrawal?: unknown;
  history?: (body: Record<string, unknown>) => unknown;
  revision?: unknown;
};

const REVISION = (targetId: string) => ({
  notifications: [{
    id: "00000000-0000-4000-8000-000000001711", targetId, documentId: "izmisljeni-rad-1",
    comment: "Ogledni komentar: doradite uvod i ispravite navode.", revisionDueAt: "2026-12-15T12:00:00.000Z",
    createdAt: "2026-11-04T09:00:00.000Z", readAt: null,
  }],
  nextBefore: null,
});

async function student(page: Page, answers: Answers = {}) {
  const server = generatedServer("puno");
  // After a recorded withdrawal the server no longer offers one (nothing is submitted).
  let withdrawn = false;
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "POST" && path.endsWith("/submission/withdrawal")) withdrawn = true;
    if (req.method() === "GET" && path.endsWith("/submission/withdrawal") && answers.withdrawal !== undefined) {
      return route.fulfill({ json: withdrawn ? { withdrawable: false, receipts: [] } : answers.withdrawal });
    }
    if (req.method() === "GET" && path === "/api/v1/notifications/returned-for-revision" && answers.revision !== undefined) return route.fulfill({ json: answers.revision });
    if (req.method() === "POST" && path === "/api/v1/student/submission-notes") {
      const { text } = req.postDataJSON() as { text: string };
      return route.fulfill({ status: 201, json: { id: "00000000-0000-4000-8000-0000000001aa", text, createdAt: "2026-11-05T22:00:00.000Z" } });
    }
    const result = server.answer("student", req.method(), path);
    if (result === "hang") return undefined;
    if (req.method() === "GET" && path.endsWith("/submission/history") && answers.history !== undefined && typeof result === "object") {
      return route.fulfill({ status: 200, json: answers.history(JSON.parse(String(result.body)) as Record<string, unknown>) });
    }
    return route.fulfill(result);
  });
}

const main = (page: Page) => page.locator("main");
const WITHDRAWABLE = { withdrawable: true, receipts: [] };

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`PR-13, PR-15: withdrawal with its deadline, the dialog, what comes next, and „Moje predaje” (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page, { withdrawal: WITHDRAWABLE });
      await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
      await setTheme(page, theme);
      await expect(main(page).getByText(/^Dok rok traje, predaju možete povući i predati ponovno\. Rok: \d{1,2}\. \d{1,2}\. \d{4}\. u \d{2}:\d{2}\.$/)).toBeVisible();
      // PR-15: the contract's history, newest first: the one in force and the withdrawn one.
      const list = main(page).getByTestId("my-submissions");
      await expect(main(page).getByRole("heading", { name: "Moje predaje" })).toBeVisible();
      await expect(list.locator("> li")).toHaveCount(2);
      await expect(list.locator("> li").first()).toContainText("Predaja 2, ");
      await expect(list.locator("> li").first()).toContainText("Posljednja zabilježena predaja.");
      await expect(list.locator("> li").nth(1)).toContainText(/Povučena \d{1,2}\. \d{1,2}\. \d{4}\. u \d{2}:\d{2}\./);
      await expect(list.getByRole("button", { name: "Preuzmi potvrdu povlačenja predaje 1" })).toBeVisible();
      await axe(page, info, `povlacenje-moguce-${width}-${theme}`);
      // PD-11 by keyboard: the dialog names the deadline; the withdrawal answers with E-11e.
      const ask = main(page).getByRole("button", { name: "Povuci predaju" });
      await ask.focus();
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name: "Povući predaju?" });
      await expect(dialog).toContainText(/Dok rok traje, rad možete ponovno mijenjati i predati iznova\. Rok: /);
      await axe(page, info, `povlacenje-dijalog-${width}-${theme}`);
      await dialog.getByRole("button", { name: "Povuci predaju" }).focus();
      await page.keyboard.press("Enter");
      await expect(main(page).getByRole("heading", { name: "Predaja je povučena" })).toBeVisible();
      await expect(main(page).getByRole("status").filter({ hasText: "Predaja je povučena. Potvrdu povlačenja možete preuzeti." })).toBeVisible();
      await expect(main(page).getByText(/^Rad možete ponovno mijenjati do .+\. Zatim ga predajte iznova\.$|^Rok je istekao /)).toBeVisible();
      await expect(main(page).getByRole("link", { name: "Otvori radni prostor" }).last()).toHaveAttribute("href", `/aplikacija/student/radni-prostor/${T3}`);
      await expect(main(page).getByText("Nastavnik u povijesti vidi i predaju i povlačenje.")).toBeVisible();
      // The sticky step bar covers the receipt's upper links at this scroll (frame, VIZ-S1, outside this lane):
      // axe counts a covered link as too small, so the check runs from the top of the page.
      await page.evaluate(() => window.scrollTo(0, 0));
      await axe(page, info, `povuceno-${width}-${theme}`);
    });
  }
}

test("PR-13: a withdrawal switched off says that the teacher or the faculty does not allow it", async ({ page }, info) => {
  await student(page, { withdrawal: { withdrawable: false, receipts: [] }, history: (body) => ({ ...body, withdrawalAllowed: false }) });
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  await expect(main(page).getByText("Nastavnik ili fakultet ne dopušta povlačenje za ovaj zadatak.")).toBeVisible();
  await expect(main(page).getByRole("button", { name: "Povuci predaju" })).toHaveCount(0);
  await axe(page, info, "povlacenje-iskljuceno");
});

test("GR-23: a team's submission names the student's own confirmation in „Moje predaje” and stays withdrawable", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await student(page, { withdrawal: WITHDRAWABLE, history: (body) => ({ ...body, events: (body.events as { kind: string; at: string }[])
    .map((e) => (e.kind === "submission" ? { ...e, teamConfirmedAt: e.at } : e)) }) });
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  const list = main(page).getByTestId("my-submissions");
  await expect(list.getByText(/^Predaja tima\. Vaša potvrda zabilježena je \d{1,2}\. \d{1,2}\. \d{4}\. u \d{2}:\d{2}\.$/)).toHaveCount(2);
  await expect(main(page).getByRole("button", { name: "Povuci predaju" })).toBeVisible();
  await axe(page, info, "predaja-tima-390");
});

test("PR-15: a history that cannot be read is said so, not shown as empty", async ({ page }) => {
  await student(page, { withdrawal: WITHDRAWABLE });
  await page.route("**/api/v1/student/assignments/*/submission/history", (route) =>
    route.fulfill({ status: 503, json: { error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503, requestId: "00000000-0000-4000-8000-000000000000" } }));
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  await expect(main(page).getByRole("alert").filter({ hasText: "Popis predaja trenutačno nije moguće učitati." })).toBeVisible();
});

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`PR-14: beside a submitted declaration, a note to it, tagged for legal review (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page);
      await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/izjava`);
      await setTheme(page, theme);
      await expect(main(page).getByText(/Izjava je predana s radom i više se ne mijenja\./)).toBeVisible();
      const section = main(page).locator("section").filter({ has: page.getByRole("heading", { name: "Ispravak izjave" }) });
      await expect(section).toContainText("za pravni pregled");
      await expect(section).toContainText("Tekst ovog odjeljka čeka pravni pregled.");
      await expect(section.getByRole("link", { name: "Povlačenje predaje" })).toHaveAttribute("href", `/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
      await axe(page, info, `ispravak-izjave-${width}-${theme}`);
      const open = section.getByRole("link", { name: "Dodaj napomenu uz izjavu" });
      await open.focus();
      await page.keyboard.press("Enter");
      const field = section.getByRole("textbox", { name: /Napomena uz izjavu/ });
      await expect(field).toBeFocused();
      await page.keyboard.type("Ogledno: izostavio sam alat za provjeru pravopisa.");
      await section.getByRole("button", { name: "Dodaj napomenu" }).click();
      await expect(section.getByRole("status")).toHaveText("Napomena uz izjavu je dodana.");
      await expect(section).toContainText("Ogledno: izostavio sam alat za provjeru pravopisa.");
      await axe(page, info, `ispravak-izjave-dodano-${width}-${theme}`);
    });
  }
}

for (const width of [390, 1280]) {
  for (const theme of ["light", "dark"] as const) {
    test(`PR-16: the request for revision on the steps, with its deadline, comment and a working „Pošalji doradu” (${width} px, ${theme})`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await student(page, { revision: REVISION(T1) });
      // This case exercises an individual revision request. The generated default
      // is a whole-work return, tested separately through the confirmation step.
      await page.route("**/api/v1/works/izmisljeni-rad-1/revision-due", route => route.fulfill({ json: { returned: null } }));
      const sends: unknown[] = [];
      await page.route("**/api/v1/revision-send", (route) => { sends.push(route.request().postDataJSON()); return route.fulfill({ json: { round: 2 } }); });
      for (const step of ["izjava", "pregled", "slanje"] as const) {
        await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/${step}`);
        await setTheme(page, theme);
        const block = main(page).locator("section").filter({ has: page.getByRole("heading", { name: "Rad je kod Vas: dorada" }) });
        await expect(block).toContainText("Dorada do 15. 12. 2026. u 13:00");
        await expect(block).toContainText("Ogledni komentar: doradite uvod i ispravite navode.");
        const send = block.getByRole("button", { name: "Pošalji doradu" });
        await expect(send).not.toHaveAttribute("aria-disabled", "true");
        if (step === "izjava") await expect(block).toContainText("Prije predaje dorade pregledajte izjavu");
        await axe(page, info, `dorada-${step}-${width}-${theme}`);
        if (step === "slanje") {
          await send.click();
          await expect(block).toContainText("Dorada je poslana nastavniku.");
          expect(sends).toHaveLength(1);
        }
      }
    });
  }
}

test("PR-16: without a request for this work the steps show no revision block", async ({ page }) => {
  await student(page, { revision: REVISION("00000000-0000-4000-8000-0000000000ff") });
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/izjava`);
  await expect(main(page).getByRole("list", { name: "Koraci predaje" })).toBeVisible();
  await expect(main(page).getByRole("heading", { name: "Rad je kod Vas: dorada" })).toHaveCount(0);
});

// PRE-R05 (PRE-37): the whole resubmission on the "puno" server's own state, no answer faked: submit, withdraw,
// the work open for writing again, submit a second time; the second receipt and two rows in „Moje predaje”.
const pressOn = async (page: Page, name: string) => {
  const button = main(page).getByRole("button", { name, exact: true });
  await expect(button).not.toHaveAttribute("aria-disabled", "true");
  await button.focus();
  await page.keyboard.press("Enter");
};
const submitFromLastStep = async (page: Page, touch = false) => {
  await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/slanje`);
  if (touch) await main(page).getByRole("button", { name: "Predaj rad", exact: true }).tap();
  else await pressOn(page, "Predaj rad");
  const confirm = page.getByRole("dialog", { name: "Predati rad?" }).getByRole("button", { name: "Predaj rad" });
  if (touch) {
    await expect(confirm).toBeInViewport({ ratio: 0.99 });
    await confirm.tap();
  } else await confirm.click();
  await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}/predaja/potvrda(\\?|$)`));
};

test.describe("Mobile resubmission", () => {
  test.use({ hasTouch: true });

  test("PRE-R05: withdrawal, the work writable again, a second submission: a new receipt and two rows in „Moje predaje”", async ({ page }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const server = generatedServer("puno");
    const calls: string[] = [];
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (req.method() === "POST") calls.push(path);
      const result = server.answer("student", req.method(), path, req.postData());
      return result === "hang" ? undefined : route.fulfill(result);
    });
    const list = main(page).getByTestId("my-submissions");

    // First submission: one receipt, one row in force.
    await submitFromLastStep(page);
    await expect(main(page).getByText("Predano 5. 11. 2026. u 23:59", { exact: true })).toBeVisible();
    await expect(list.locator("> li")).toHaveCount(1);
    await expect(list.locator("> li").first()).toContainText("Posljednja zabilježena predaja.");

    // Withdrawal: the page says what comes next and offers the work again.
    await pressOn(page, "Povuci predaju");
    await page.getByRole("dialog", { name: "Povući predaju?" }).getByRole("button", { name: "Povuci predaju" }).click();
    await expect(main(page).getByRole("heading", { name: "Predaja je povučena" })).toBeVisible();
    await expect(list.locator("> li")).toHaveCount(1);
    await expect(list.locator("> li").first()).toContainText("Predaja 1, ");
    await expect(list.locator("> li").first()).toContainText(/Povučena \d{1,2}\. \d{1,2}\. \d{4}\. u \d{2}:\d{2}\./);

    // The editor is open for writing again.
    await main(page).getByRole("link", { name: "Otvori radni prostor" }).last().click();
    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}(\\?|$)`));
    await expect(page.locator('.ProseMirror[contenteditable="true"]')).toBeVisible();

    expect(calls.filter((c) => c === "/api/v1/submission/v4")).toHaveLength(1);
    // Second submission: a new receipt, the earlier one withdrawn, the new one in force.
    await submitFromLastStep(page, true);
    await expect(main(page).getByText("Predano 5. 11. 2026. u 23:59", { exact: true })).toBeVisible();
    await expect(main(page).getByRole("button", { name: "Povuci predaju", exact: true })).toBeVisible();
    await expect(list.locator("> li")).toHaveCount(2);
    const decision = main(page).getByRole("region", { name: "Odluka o radu" });
    await expect(decision.getByRole("status")).toHaveText("Rad čeka odluku nastavnika.");
    await expect(decision.getByRole("button", { name: "Prihvati cijeli rad" })).toHaveCount(0);
    await expect(list.locator("> li").first()).toContainText("Predaja 2, ");
    await expect(list.locator("> li").first()).toContainText("Posljednja zabilježena predaja.");
    await expect(list.locator("> li").nth(1)).toContainText("Predaja 1, ");
    await expect(list.locator("> li").nth(1)).toContainText(/Povučena /);
    expect(calls.filter((c) => c.endsWith("/submission/withdrawal"))).toHaveLength(1);
    expect(calls.filter((c) => c === "/api/v1/submission/v4")).toHaveLength(2);
    expect(calls.filter((c) => c.endsWith("/revision-send"))).toHaveLength(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await axe(page, info, "ponovna-predaja");
  });
});

test("a whole-work return opens formal resubmission and cannot send a paragraph response", async ({ page }) => {
  await student(page, { revision: REVISION(T1) });
  const calls: string[] = [];
  page.on("request", (req) => { if (req.url().endsWith("/revision-send")) calls.push(req.method()); });
  await page.route("**/api/v1/works/izmisljeni-rad-1/revision-due", route => route.fulfill({ json: {
    returned: { round: 1, revisionDueAt: "2026-12-15T12:00:00.000Z", returnedAt: "2026-11-04T09:00:00.000Z" },
  } }));
  const path = `/aplikacija/student/radni-prostor/${T1}/predaja/`;
  await page.goto(path + "izjava");
  const block = main(page).locator("section").filter({ has: page.getByRole("heading", { name: "Rad je kod Vas: dorada" }) });
  await block.getByRole("link", { name: "Otvori predaju dorađenog rada" }).click();
  await expect(page).toHaveURL(path + "slanje");
  await expect(block).toContainText("Za novu predaju odaberite");
  await expect(block.getByRole("button", { name: "Pošalji doradu" })).toHaveCount(0);
  expect(calls).toEqual([]);
});

for (const width of [320, 390, 1440]) test("three submissions compare only the selected receipts at " + width, async ({ page }) => {
  await page.setViewportSize({ width, height: width === 320 ? 640 : width === 390 ? 844 : 960 });
  await student(page, { history: body => {
    const first = (body.events as { receipt: { payload: object } }[])[0]!;
    return { ...body, events: [3, 1, 2].map(attempt => {
      const id = "00000000-0000-4000-8000-00000000c00" + attempt;
      const revision = attempt * 3;
      return { ...first, attempt, revision, id, submissionId: id, at: "2026-11-0" + attempt + "T11:00:00.000Z",
        receipt: { ...first.receipt, payload: { ...first.receipt.payload, submissionId: id, revision, assignmentId: T3 } } };
    }) };
  } });
  let calls = 0;
  await page.route("**/works/*/compare?*", route => {
    calls++;
    const query = new URL(route.request().url()).searchParams;
    expect(query.get("from")).toBe("3");
    expect(query.get("to")).toBe("9");
    return route.fulfill({ json: { from: 3, to: 9, blocks: [
      { change: "removed", kind: "paragraph", text: "Usporedili smo dva lokalna portala." },
      { change: "added", kind: "paragraph", text: "Usporedili smo četiri lokalna portala tijekom ožujka." },
    ] } });
  });
  await page.goto(`/aplikacija/student/radni-prostor/${T3}/predaja/potvrda`);
  await setTheme(page, "dark");
  await page.getByText("Usporedi predaje", { exact: true }).click();
  const earlier = page.getByLabel("Ranija predaja");
  await expect(earlier.locator("option:checked")).toHaveText("Predaja 2 (V6)");
  await earlier.selectOption({ index: 0 });
  expect(calls).toBe(0);
  await page.getByRole("button", { name: "Usporedi tekst" }).click();
  const panel = earlier.locator("xpath=ancestor::details[1]");
  await expect(panel.locator("ins").first()).toBeVisible();

  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.getByLabel("Kasnija predaja").selectOption({ index: 0 });
  await expect(panel.locator("ins")).toHaveCount(0);
  expect(calls).toBe(1);
});
