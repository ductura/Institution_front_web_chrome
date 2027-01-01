// OC-40: "Označi kao riješeno" on a comment whose text was not changed asks the student for an explanation,
// sends it to the mentor and only then resolves the comment. The comment routes are answered here as the
// server answers them (422 until the student's word is the last one). Every text and identifier is invented.
import { startWithEditorPanel } from "./open-editor-panel";
import { expect, test } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const THREAD = "00000000-0000-4000-8000-0000000000e1";
const EXPLANATION = "Pojam je objašnjen u prvom poglavlju.";

test("OC-40: a comment is resolved with an explanation when the text stays as it is", async ({ page }) => {
  const server = generatedServer("puno");
  const calls: string[] = [];
  let state = "open";
  const replies: string[] = [];
  const row = (n: number, role: "teacher" | "student", body: string) => ({
    threadId: THREAD, commentId: `00000000-0000-4000-8000-0000000000f${n}`, position: n, authorRole: role, isOwn: role === "student",
    body, state, createdWindow: "2026-11-04T10:00:00.000Z", deletedWindow: null, anchor: null,
  });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const action = req.method() === "POST" ? /\/comments\/(list|reply|resolve)$/u.exec(path)?.[1] : undefined;
    if (action === "list") return route.fulfill({ json: { comments: [row(1, "teacher", "Objasni ovaj pojam."), ...replies.map((body, i) => row(i + 2, "student", body))] } });
    if (action) calls.push(action);
    if (action === "reply") {
      replies.push((req.postDataJSON() as { body: string }).body);
      return route.fulfill({ json: { id: "00000000-0000-4000-8000-0000000000f2" } });
    }
    if (action === "resolve") {
      if (replies.length === 0) return route.fulfill({ status: 422, json: { error: "invalid_input" } });
      state = "resolved";
      return route.fulfill({ status: 204 });
    }
    const result = server.answer("student", req.method(), path);
    return result === "hang" ? undefined : route.fulfill(result);
  });

  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  await page.getByRole("tab", { name: /^Mentor/ }).click();
  const comments = page.locator("[data-comments-root]");
  await expect(comments.getByText("Objasni ovaj pojam.").first()).toBeVisible();

  const resolve = comments.getByRole("button", { name: "Označi kao riješeno" });
  if (!(await resolve.isVisible())) await comments.getByRole("button", { name: "Više radnji za ovaj komentar" }).first().click();
  await resolve.click();
  await expect(comments.getByText(/^Izmijenite označeni tekst ili napišite mentoru/u)).toBeVisible();
  const field = comments.getByLabel("Što ste napravili ili zašto tekst ostaje");
  await expect(field).toBeFocused();
  await field.fill(EXPLANATION);
  await comments.getByRole("button", { name: "Pošalji i označi kao riješeno" }).click();

  await expect(field).toHaveCount(0);
  await expect(comments.getByText("Promjena je zabilježena.")).toBeVisible();
  await expect(resolve).toHaveCount(0);
  expect(calls).toEqual(["resolve", "reply", "resolve"]);
  expect(replies).toEqual([EXPLANATION]);
});
