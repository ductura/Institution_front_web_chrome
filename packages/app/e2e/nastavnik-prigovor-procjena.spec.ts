// NF-N-PRIGOVOR-WEB: the teacher sees the objections of an assignment on the page of its submissions and answers
// them in the review of the work. The server is the VIZ "puno" teacher with the objection routes answered here; every
// text is invented. A recorded answer shows only after the server's 200; axe finds nothing.
import { axe } from "./a11y/check";
import { openWorkFolds } from "./fixtures/folds";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { PREDANI_RAD } from "../test-fakes/viz-nastavnik";
import { objectionsListHr as list } from "../src/host/teacher/submissions/prigovori/messages.hr";
import { objectionAnswerHr as t } from "../src/host/teacher/work/rubric/messages.hr";
import { generatedServer } from "./viz/server";

const P1 = "00000000-0000-4000-8000-000000336a02";
const O1 = "00000000-0000-4000-8000-000000336b01";
const STUDENT = "00000000-0000-4000-8000-000000336c01";
const row = (over: Record<string, unknown> = {}) => ({
  id: O1, publicationId: P1, criterionId: "tema", nodeId: null, text: "Ne slažem se s razinom.", state: "received", answer: null,
  correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null, documentId: PREDANI_RAD, studentId: STUDENT, answeredBy: null, ...over,
});

async function teacher(page: Page) {
  const generated = generatedServer("puno");
  const sent: unknown[] = [];
  let objections: unknown[] = [row()];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = generated.answer("teacher", req.method(), new URL(req.url()).pathname, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.route("**/api/v1/teacher/assignments/*/assessment-objections", (route) => route.fulfill({ json: { objections } }));
  await page.route("**/api/v1/teacher/assignments/*/assessment-objections/*/answer", (route) => {
    const body = route.request().postDataJSON() as { outcome: string; text: string };
    sent.push(body);
    const answered = row({ state: body.outcome, answer: body.text, answeredAt: "2026-12-13T11:00:00.000Z", answeredBy: STUDENT });
    objections = [answered];
    return route.fulfill({ json: { objection: answered } });
  });
  return sent;
}

test("the submissions page lists the objection by student and state in words, and links to the review of the work", async ({ page }, info) => {
  await teacher(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/aplikacija/nastavnik/zadatak/${T1}/predaje`);
  const section = page.getByTestId("prigovori-predaje");
  await expect(section.getByRole("heading", { name: list.heading })).toBeVisible();
  await expect(section.getByTestId("prigovori-stanje-reda")).toHaveText(`${list.stateLabel}: ${list.states.received}.`);
  await expect(section).toContainText("Ne slažem se s razinom.");
  await expect(section.getByRole("link", { name: list.answerLink })).toHaveAttribute("href", new RegExp(`/nastavnik/rad/${PREDANI_RAD}$`));
  await axe(page, info, "prigovori-predaje");
});

test("the review of the work holds the answer: recorded only after the server answers", async ({ page }, info) => {
  const sent = await teacher(page);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}`);
  const section = page.getByTestId("prigovori-rad");
  await openWorkFolds(page);
  await expect(section).toBeVisible();
  await expect(section.getByRole("button", { name: t.send })).toBeDisabled();
  await axe(page, info, "prigovor-odgovor");
  await section.getByLabel(t.answerLabel).fill("Razina je ostala; pregledao sam argumente.");
  await section.getByRole("button", { name: t.send }).click();
  await expect(section.getByTestId("prigovor-poruka")).toHaveText(t.recorded);
  await expect(section.getByTestId("objection-answer")).toContainText("pregledao sam argumente");
  expect(sent).toEqual([{ outcome: "answered", text: "Razina je ostala; pregledao sam argumente." }]);
  await axe(page, info, "prigovor-odgovoren");
});
