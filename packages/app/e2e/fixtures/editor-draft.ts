import { expect, type Page } from "./test";
import { skipGuide } from "./guide";
import { generatedServer } from "../viz/server";
import { DOKUMENT_T1 } from "../../test-fakes/viz-predaja";
import { FIKSNI_DATUM, T1 } from "../../test-fakes/viz-scenariji";

export const studentPath = `/aplikacija/student/radni-prostor/${T1}`;
export const teacherPath = `/aplikacija/nastavnik/rad/${DOKUMENT_T1}`;

/** Observe writes separately from submissions. Typing can legitimately autosave. */
export async function openDraft(page: Page, role: "student" | "teacher" = "student", scenario: "puno" | "prototip" = "puno") {
  const server = generatedServer(scenario);
  const writes: string[] = [], submissions: string[] = [];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() !== "GET") {
      if (/\/(?:submit|submission|submissions)(?:\/|$)/.test(path)) submissions.push(path);
      if (/\/(?:live|commit|submit|submission|submissions|assistant\/requests|comments\/create|revision-requests\/create)(?:\/|$)/.test(path))
        writes.push(path);
    }
    const result = server.answer(role, req.method(), path, req.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  const url = role === "teacher" ? teacherPath : studentPath;
  await page.goto(url);
  const editor = page.locator('article[data-sheet-theme] .ProseMirror[contenteditable="true"]').first();
  if (role === "student") {
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
  } else {
    await expect(page.locator("header[data-teacher-live]")).toBeVisible();
  }
  return { editor, url, writes, submissions };
}
