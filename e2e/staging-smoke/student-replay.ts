import { expect, type Page, type Response } from '@playwright/test';

import { replayViewKind, studentReplayPath, studentReplayWork } from './student-replay-work.mjs';
import { REPLAY_PATH } from './write-policy.mjs';

type ReplayWork = { assignmentId: string; documentId: string };

export async function readStudentReplayWork(page: Page): Promise<ReplayWork | null> {
  const response = await page.request.get('/api/v1/student/works', { maxRedirects: 0 }).catch(() => null);
  expect(response?.status(), 'Čitanje popisa oglednih radova').toBe(200);
  const body: unknown = await response!.json().catch(() => null);
  return studentReplayWork(body);
}

function isFirstReplayPage(response: Response, origin: string, documentId: string) {
  const request = response.request();
  if (request.method() !== 'POST' || response.url() !== `${origin}${REPLAY_PATH}` || response.fromServiceWorker()) return false;
  try {
    const body = request.postDataJSON();
    return body?.from === 0 && body.documentId === documentId;
  } catch {
    return false;
  }
}

/** Check the real browser replay from a signed-in student session at both viewport widths. */
export async function checkStudentReplay(page: Page, origin: string, work: ReplayWork, base = '/aplikacija') {
  const path = studentReplayPath(work.assignmentId, base);
  const checkAtWidth = async (width: number, refresh: boolean) => {
    await page.setViewportSize({ width, height: 900 });
    const pending = page.waitForResponse((response) => isFirstReplayPage(response, origin, work.documentId), { timeout: 35_000 });
    const navigation = refresh
      ? page.reload({ waitUntil: 'domcontentloaded', timeout: 35_000 })
      : page.goto(`${origin}${path}`, { waitUntil: 'domcontentloaded', timeout: 35_000 });
    const [replay, screen] = await Promise.all([pending, navigation]).catch(() => {
      throw new Error(`Reprodukcija oglednog rada nije odgovorila pri širini ${width}.`);
    });
    expect(screen?.status(), `Stranica reprodukcije pri širini ${width}`).toBe(200);
    expect(replay.status(), `Čitanje reprodukcije pri širini ${width}`).toBe(200);
    const location = new URL(page.url());
    expect(location.origin === origin && location.pathname === path, `Reprodukcija je ostala na očekivanoj stranici pri širini ${width}`).toBe(true);
    const kind = replayViewKind(await replay.json().catch(() => null));
    const overview = page.locator(kind === 'empty' ? '[data-empty-replay]' : '[data-overview]:not([data-empty-replay])');
    await expect(overview.locator('[data-made]')).toBeVisible({ timeout: 25_000 });
    await expect(overview.locator('[data-session-panel]')).toBeVisible({ timeout: 25_000 });
    return kind;
  };
  const initial = await checkAtWidth(360, false);
  expect(await checkAtWidth(1440, true), 'Vrsta prikaza nakon osvježenja').toBe(initial);
  return initial;
}
