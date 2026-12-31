import { readFileSync } from "node:fs";
import { fakeServer } from "./a11y/fake-server";
import { expect, test } from "./fixtures/test";

type HistoryVector = {
  route: string; name: string;
  request: { params: { assignmentId: string; studentId: string } };
  response: { body: { events: {
    submissionId: string; revision: number; receipt: { payload: { documentId: string } } | null;
  }[] } };
};

test.use({ hasTouch: true });

test("mobile teacher checks a lost final response without accepting the resubmission twice", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await fakeServer(page, "teacher");
  const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as HistoryVector[];
  const history = vectors.find(v => v.route === "teacher.submission-history.get" && v.name === "history")!;
  const { assignmentId, studentId } = history.request.params;
  const [first, withdrawal, latest] = history.response.body.events;
  const receipt = first!.receipt!;
  const { documentId } = receipt.payload;
  const { submissionId, revision } = latest!;
  // Supply the missing second receipt in the invented history: first V7, withdrawal, then V9.
  const events = [first, withdrawal, { ...latest, receipt: {
    ...receipt, payload: { ...receipt.payload, submissionId, revision },
  } }];
  const task = "**/api/v1/teacher/assignments/" + assignmentId;
  await page.route(task + "/submissions", route => route.fulfill({ json: { submissions: [{
    studentId, documentId, submitted: true, revision, requestedMinute: "2026-12-20T22:05:00.000Z", afterDeadline: false,
  }] } }));
  await page.route(task + "/students/" + studentId + "/submission-history", route => route.fulfill({ json: { events } }));
  const work = "**/api/v1/works/" + documentId;
  await page.route(work + "/compare?*", route => {
    const query = new URL(route.request().url()).searchParams;
    expect([query.get("from"), query.get("to")]).toEqual(["7", "9"]);
    return route.fulfill({ json: { from: 7, to: 9, blocks: [
      { change: "removed", kind: "paragraph", text: "Istražili smo dva vrta." },
      { change: "added", kind: "paragraph", text: "Istražili smo četiri vrta." },
    ] } });
  });

  // IDE-N12: each submitted round is read on its own; the teacher does not get the text of the first one (404).
  for (const [version, text] of [[7, "Istražili smo dva vrta."], [9, "Istražili smo četiri gradska vrta."]] as const) {
    const document = JSON.stringify({ nodes: [{ id: "odlomak", type: "paragraph", children: [{ type: "text", text }] }] });
    await page.route("**/api/v1/works/" + documentId + "/versions/" + version, route => route.fulfill({ status: 404, json: {} }));
    await page.route("**/api/v1/teacher/works/" + documentId + "/submission-versions/" + version,
      route => route.fulfill(version === 7 ? { status: 404, json: {} }
        : { json: { revision: version, round: 1, current: true, document } }));
  }

  const writes: unknown[] = [];
  const saved = "2026-12-20T22:15:00.000Z";
  await page.route(work + "/submission-acceptance", route => {
    if (route.request().method() === "PUT") {
      writes.push(route.request().postDataJSON());
      // The server recorded the decision, but the reply never reached the teacher.
      return route.abort("connectionreset");
    }
    expect(route.request().method()).toBe("GET");
    return route.fulfill({ json: { submissionId, revision, acceptedAt: writes.length ? saved : null } });
  });

  await page.goto("/aplikacija/nastavnik/zadatak/" + assignmentId + "/predaje");
  // The history sits in the row's "⋯" menu.
  const more = page.locator('summary[aria-label^="Više radnji:"]');
  const historyButton = page.getByRole("button", { name: /^Povijest predaja:/ });
  // Layout counts in 1/64 px, but bottom minus top can come out as 43.99997 for a 44 px box. Two decimals still fail 43.98.
  const height = async (target: typeof more) => Number((await target.evaluate(el => el.getBoundingClientRect().height)).toFixed(2));
  const row = page.locator("[data-submission-row]").filter({ has: more });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(row).toBeVisible();
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect(await height(more)).toBeGreaterThanOrEqual(44);
  }
  await more.tap();
  expect(await height(historyButton)).toBeGreaterThanOrEqual(44);
  await historyButton.tap();
  const decision = page.getByRole("region", { name: "Odluka o radu" });
  await expect(decision).toContainText("Predaja 2, V9");
  await page.getByText("Usporedi predaje", { exact: true }).click();
  await page.getByRole("button", { name: "Usporedi tekst" }).click();
  const diff = page.locator("details").filter({ hasText: "Usporedi predaje" });
  await expect(diff.locator("del")).toContainText("dva");
  await expect(diff.locator("ins")).toContainText("četiri");

  const rounds = page.locator("details").filter({ hasText: "Jedan odlomak kroz predaje" });
  await rounds.locator("summary").click();
  await rounds.getByRole("button", { name: "Prikaži odlomke" }).click();
  await expect(rounds.locator("li")).toHaveCount(2);
  await expect(rounds.locator("li").nth(0)).toContainText("Tekst ove predaje nije dostupan.");
  await expect(rounds.locator("li").nth(1)).toContainText("Istražili smo četiri gradska vrta.");
  expect(await rounds.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  if (process.env.SNIMKA) await rounds.screenshot({ path: process.env.SNIMKA });
  await rounds.locator("summary").click();

  await decision.getByRole("button", { name: "Prihvati cijeli rad" }).click();
  await expect(decision.getByRole("status")).toContainText("Ocjena i mentorova suglasnost ostaju zasebne.");
  const confirm = decision.getByRole("button", { name: "Potvrdi prihvaćanje predaje 2" });
  await confirm.scrollIntoViewIfNeeded();
  await expect(confirm).toBeInViewport({ ratio: 1 });
  expect(await decision.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  expect(writes).toEqual([]);
  await confirm.tap();
  await expect(decision.getByRole("status")).toContainText("Spremanje nije potvrđeno.");
  await expect(decision.getByRole("button")).toHaveCount(1);
  await decision.getByRole("button", { name: "Provjeri odluku" }).click();
  await expect(decision.getByRole("status")).toContainText("Rad prihvaćen");
  await expect(decision.locator("time")).toHaveAttribute("datetime", saved);
  await expect(decision.getByRole("button")).toHaveCount(0);
  await expect(diff.locator("ins")).toContainText("četiri");
  expect(writes).toEqual([{ submissionId }]);
});
