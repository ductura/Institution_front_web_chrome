// NF-N-PRIGOVOR-WEB: the student files an objection to the published assessment, with the period and the state in
// words; after the period the button is replaced by the explanation. The server is the VIZ "puno" scenario with the
// assessment and objection routes answered here; every text is invented. axe finds nothing in any state.
import { axe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { startWithEditorPanel } from "./open-editor-panel";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { objectionHr as t } from "../src/host/shared/objection/messages.hr";
import { generatedServer } from "./viz/server";

const LV = [{ label: "Početna", descriptor: "" }, { label: "Razvijena", descriptor: "Razvijeni opis." }, { label: "Cjelovita", descriptor: "Cjeloviti opis." }];
const PUBLICATION = "00000000-0000-4000-8000-000000336a02";
const publication = {
  id: PUBLICATION, rubricVersion: 2, selectedLevels: [{ criterionId: "tema", level: 2 }, { criterionId: "argument", level: 1 }],
  feedback: "Ogledno obrazloženje nastavnika.", replaces: null, publishedAt: "2026-12-10T10:00:00.000Z",
  criteria: [{ id: "tema", title: "Tema rada", levels: LV }, { id: "argument", title: "Argument", levels: LV }],
};
const received = (text: string, criterionId: string | null) => ({
  id: "00000000-0000-4000-8000-000000336b01", publicationId: PUBLICATION, criterionId, nodeId: null, text, state: "received",
  answer: null, correctedPublicationId: null, createdAt: "2026-12-11T09:00:00.000Z", answeredAt: null,
});

type Server = { posted: unknown[]; objections: unknown[] };

async function open(page: Page, window: { open: boolean }, objections: unknown[] = [], post?: (body: { text: string; criterionId: string | null }) => { status: number; json: unknown }): Promise<Server> {
  const generated = generatedServer("puno");
  const server: Server = { posted: [], objections: [...objections] };
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = generated.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.route("**/api/v1/works/*/assessment-publication", (route) => route.fulfill({ json: { publication } }));
  await page.route("**/api/v1/works/*/assessment-objections", (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { publicationId: string; text: string; criterionId: string | null };
      server.posted.push(body);
      const answer = post?.(body) ?? { status: 201, json: { objection: received(body.text, body.criterionId) } };
      if (answer.status === 201) server.objections.push((answer.json as { objection: unknown }).objection);
      return route.fulfill({ status: answer.status, json: answer.json });
    }
    return route.fulfill({ json: { window: { publicationId: PUBLICATION, openUntil: "2026-12-20T22:59:59.000Z", open: window.open }, objections: server.objections } });
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await page.getByRole("tab", { name: "Pregled" }).click();
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.getByRole("button", { name: "Upute", exact: true }).click();
  return server;
}

test("while the period is open: the date, the form, and the objection appears only after the server's 201", async ({ page }, info) => {
  const server = await open(page, { open: true });
  await expect(page.getByTestId("objection-window")).toContainText("Prigovor možete uložiti do 20. 12. 2026.");
  await expect(page.getByTestId("objection-none")).toHaveText(t.none);
  const panel = page.getByTestId("objection-panel");
  const send = panel.getByRole("button", { name: t.file });
  await expect(send).toBeDisabled();
  await axe(page, info, "prigovor-otvoren");
  await panel.getByLabel(t.fieldCriterion).selectOption({ label: "Argument" });
  await panel.getByLabel(t.fieldText).fill("Ne slažem se s razinom za argument.");
  await send.click();
  await expect(page.getByTestId("objection-message")).toHaveText(t.filed);
  await expect(page.getByTestId("objection-state")).toHaveText(`${t.stateLabel}: ${t.states.received}.`);
  await expect(page.getByTestId("objection-item")).toContainText("Argument");
  expect(server.posted).toEqual([{ publicationId: PUBLICATION, text: "Ne slažem se s razinom za argument.", criterionId: "argument", nodeId: null }]);
  await axe(page, info, "prigovor-uložen");
});

test("a refused filing adds nothing and keeps the text", async ({ page }) => {
  await open(page, { open: true }, [], () => ({ status: 503, json: { code: "unavailable" } }));
  const panel = page.getByTestId("objection-panel");
  await panel.getByLabel(t.fieldText).fill("Tekst koji ostaje.");
  await panel.getByRole("button", { name: t.file }).click();
  await expect(panel.getByRole("alert")).toContainText(t.failed);
  await expect(page.getByTestId("objection-item")).toHaveCount(0);
  await expect(panel.getByLabel(t.fieldText)).toHaveValue("Tekst koji ostaje.");
});

test("after the period there is no button, only the explanation; the filed objection and the answer stay readable", async ({ page }, info) => {
  const answered = {
    ...received("Ne slažem se.", "tema"), state: "corrected", answer: "Procjena je ispravljena.",
    answeredAt: "2026-12-12T09:00:00.000Z", correctedPublicationId: PUBLICATION,
  };
  await open(page, { open: false }, [answered]);
  await expect(page.getByTestId("objection-closed")).toContainText("Rok za prigovor istekao je 20. 12. 2026.");
  await expect(page.getByTestId("objection-panel").getByRole("button", { name: t.file })).toHaveCount(0);
  await expect(page.getByTestId("objection-form")).toHaveCount(0);
  await expect(page.getByTestId("objection-state")).toHaveText(`${t.stateLabel}: ${t.states.corrected}.`);
  await expect(page.getByTestId("objection-answer")).toContainText("Procjena je ispravljena.");
  await axe(page, info, "prigovor-istekao");
});
