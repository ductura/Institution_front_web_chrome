import { expect, type Browser, type Page } from '@playwright/test';

import { app, webOrigin } from './stog';
import { dismissGuide, signInDemoStudent } from './student';

// E2E-MREZA-KAOS: helpers for the unstable-network system tests (mreza-kaos.sistem.ts).
// All text is made up; the work is the seed's „Seminarski rad: kućno kompostiranje”.

export const ASSIGNMENT_TITLE = 'Seminarski rad: kućno kompostiranje';
export const COMMIT_URL = '**/api/v1/evidence/commit';
// The texts of the status chip (src/components/editor/StatusBar.tsx), as in editor-val1.sistem.ts.
export const SYNCED = 'Spremljeno na poslužitelju';
export const LOCAL = 'Spremljeno na uređaju';
export const BLOCKED = 'Otvoreno u drugoj kartici, samo čitanje';
export const LONG_MS = 45_000;

export const editorOf = (page: Page) => page.getByRole('textbox', { name: 'Tekst rada', exact: true });
export const chipOf = (page: Page) => page.locator('footer[aria-label="Stanje rada"]').locator('[data-tone]').first();

/** A line unique to this run and call, so a repeated run never matches earlier text. */
export const unique = (what: string) => `${what} ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export async function seedAssignmentId(page: Page) {
  const response = await page.request.get('/api/v1/student/assignments');
  expect(response.status(), 'GET /api/v1/student/assignments').toBe(200);
  const { courses } = await response.json() as { courses: { assignments: { id: string; title: string }[] }[] };
  const found = courses.flatMap((course) => course.assignments).find((a) => a.title === ASSIGNMENT_TITLE);
  expect(found, `the seed assignment „${ASSIGNMENT_TITLE}”`).toBeTruthy();
  return found!.id;
}

export async function openWork(page: Page, id: string) {
  await page.goto(app(`/student/radni-prostor/${id}`));
  await expect(editorOf(page)).toHaveAttribute('aria-readonly', 'false', { timeout: 30_000 });
  await dismissGuide(page);
}

/** Appends one paragraph at the end of the work, as a student typing a new line. */
export async function appendParagraph(page: Page, text: string) {
  const editor = editorOf(page);
  await editor.focus();
  await editor.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.insertText(text);
  await expect(editor).toContainText(text);
}

/** Records every text the status chip shows, also those that last only a moment. */
export async function recordChip(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as { __chipSeen: string[] }).__chipSeen = seen;
    const read = () => {
      const chip = document.querySelector('footer[aria-label="Stanje rada"] [data-tone]');
      const text = chip?.textContent?.trim();
      if (text && seen.at(-1) !== text) seen.push(text);
    };
    new MutationObserver(read).observe(document, { subtree: true, childList: true, characterData: true });
  });
  return () => page.evaluate(() => (window as unknown as { __chipSeen: string[] }).__chipSeen.slice());
}

/**
 * What the server holds, read in a fresh context with no journal: the work is opened
 * after signing in and the text is the editor's. Returns how many times `needle` occurs.
 */
export async function occurrencesOnServer(browser: Browser, id: string, needle: string) {
  const fresh = await browser.newContext({ baseURL: webOrigin });
  try {
    const page = await fresh.newPage();
    await signInDemoStudent(page);
    await openWork(page, id);
    const text = (await editorOf(page).textContent()) ?? '';
    return text.split(needle).length - 1;
  } finally {
    await fresh.close();
  }
}
