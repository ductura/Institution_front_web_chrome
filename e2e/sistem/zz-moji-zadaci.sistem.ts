import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { demoStudentHome, demoTeacherHome, webOrigin } from './stog';
import { signInDemoStudent, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork, postFromPage } from './svjez-zadatak';

// No intercepted responses. Every run uses a new course and an invented account on the isolated stack.
async function request(page: Page, path: string, method = 'GET', body?: object) {
  return page.evaluate(async ({ path, method, body }) => {
    const response = await fetch(path, {
      method, cache: 'no-store',
      ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json() };
  }, { path, method, body });
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true }).first();
async function detail(page: Page, id: string) {
  const row = page.locator('#mz-' + id);
  await expect(row).toBeVisible({ timeout: 20000 });
  if (await row.getAttribute('aria-expanded') !== 'true') await row.click();
  const panel = page.locator('#mz-zadatak');
  await expect(panel).toBeVisible();
  const more = panel.getByRole('button', { name: /Više o zadatku/ });
  if (await more.isVisible()) await more.click();
  return panel;
}

test('STE-ZAD-1 · Moji zadaci od nastavnika do dva uređaja i natrag', async ({ browser }, info) => {
  test.setTimeout(180000);
  const title = 'Ogledni zadatak ' + randomUUID().slice(0, 8);
  const desk = await browser.newContext({ baseURL: webOrigin, viewport: { width: 1440, height: 900 } });
  const other = await browser.newContext({ baseURL: webOrigin, viewport: { width: 390, height: 844 }, hasTouch: true });
  const faculty = await browser.newContext({ baseURL: webOrigin });
  try {
    const first = await desk.newPage(), second = await other.newPage(), teacher = await faculty.newPage();
    await signInThroughPreloader(teacher, 'demo-teacher');
    await expect(teacher).toHaveURL(webOrigin + demoTeacherHome);
    const { assignmentId: id, code } = await createFreshAssignment(teacher, { title, courseName: 'Kolegij ' + randomUUID().slice(0, 8) });
    const account = await signInUnenrolledStudent(first);
    await enrolFirstCourseAndStartWork(first, code, id);
    const root = '/api/v1/student/assignments/' + id;
    const plan = root + '/plan';
    const requests = root + '/extension-requests';
    const inbox = '/api/v1/teacher/assignments/' + id + '/extension-requests';
    const step = 'Provjeriti izvore';
    await first.goto(demoStudentHome);
    const row = first.locator('#mz-' + id);
    const display = first.locator('[data-task-layout][data-view]');
    await expect(row).toContainText(title, { timeout: 20000 });
    await expect(display).toHaveAttribute('data-view', 'Popis');
    const capture = async (page: Page, width: number) => {
      await page.evaluate(() => document.fonts.ready.then(() => true));
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: info.outputPath('zadaci-' + width + '.png') });
    };
    await capture(first, 1440);
    for (const [menu, item] of [['Filtri', 'Svi kolegiji'], ['Način poretka, Poredaj', 'Po nazivu']] as const) {
      await button(first, menu).click();
      await button(first, item).click();
      await first.keyboard.press('Escape');
      await expect(row).toContainText(title);
    }
    for (const mode of ['Kompaktno', 'Mreža', 'Tablica', 'Kalendar', 'Podijeljeno', 'Popis']) {
      const open = button(first, 'Prikaz');
      if (await open.getAttribute('aria-expanded') !== 'true') await open.click();
      await button(first, mode).click();
      await expect(display).toHaveAttribute('data-view', mode);
      await first.keyboard.press('Escape');
    }
    const panel = await detail(first, id);
    await expect(panel.getByRole('heading', { name: title })).toBeVisible();
    await panel.getByRole('button', { name: /Dodaj korake/ }).click();
    const input = panel.getByRole('textbox', { name: 'Novi korak' });
    await input.fill(step);
    const saved = first.waitForResponse(r => r.url().endsWith(plan) && r.request().method() === 'PUT');
    await panel.getByRole('button', { name: 'Dodaj korak', exact: true }).click();
    expect((await saved).status()).toBe(200);
    const before = (await request(first, plan)).data;
    expect(before.steps).toEqual([expect.objectContaining({ text: step, done: false })]);
    const suggested = await request(first, plan + '/suggestion?wordGoal=1200');
    expect(suggested.status).toBe(200);
    expect(suggested.data.status).toBe('planned');
    expect(suggested.data.steps.length).toBeGreaterThan(0);
    await first.reload();
    await expect((await detail(first, id)).getByRole('checkbox', { name: step })).toHaveAttribute('aria-checked', 'false');
    await signInDemoStudent(second, account);
    await expect(second.locator('#mz-' + id)).toContainText(title);
    await capture(second, 390);
    const mobile = await detail(second, id);
    const check = mobile.getByRole('checkbox', { name: step });
    await expect(check).toHaveAttribute('aria-checked', 'false');
    const updated = second.waitForResponse(r => r.url().endsWith(plan) && r.request().method() === 'PUT');
    await check.click();
    expect((await updated).status()).toBe(200);
    const confirmed = (await request(first, plan)).data;
    expect(confirmed.steps).toEqual([{ ...before.steps[0], done: true }]);
    expect(confirmed.stateVersion).not.toBe(before.stateVersion);
    const stale = await request(first, plan, 'PUT', { expectedStateVersion: before.stateVersion, steps: [] });
    expect(stale.status).toBe(409);
    expect((await request(first, plan)).data).toEqual(confirmed);
    await first.setViewportSize({ width: 820, height: 1050 });
    await first.reload();
    await expect((await detail(first, id)).getByRole('checkbox', { name: step })).toHaveAttribute('aria-checked', 'true');
    await capture(first, 820);
    await desk.setOffline(true);
    try {
      expect(await first.evaluate(async path => {
        try { await fetch(path, { cache: 'no-store' }); return false; } catch { return true; }
      }, plan)).toBe(true);
    } finally { await desk.setOffline(false); }
    expect((await request(first, plan)).data).toEqual(confirmed);
    const filing = { kind: 'extension', reasonId: 'technical', note: 'Ogledni zahtjev', proposedAt: new Date(Date.now() + 32 * 86400000).toISOString(), requestKey: randomUUID() };
    const filed = await postFromPage(first, requests, filing);
    expect(filed.status).toBe(201);
    const pending = filed.body.request;
    expect(pending.state).toBe('pending');
    expect((await postFromPage(first, requests, filing)).body.request.id).toBe(pending.id);
    expect((await request(teacher, inbox + '-v2')).data.requests).toEqual([expect.objectContaining({ id: pending.id, state: 'pending' })]);
    expect((await request(second, requests + '/' + pending.id, 'DELETE')).data.request.state).toBe('withdrawn');
    const again = await postFromPage(second, requests, { ...filing, requestKey: randomUUID() });
    expect(again.status).toBe(201);
    const decision = await postFromPage(teacher, inbox + '/' + again.body.request.id + '/decision', { decision: 'approve', kind: 'extension' });
    expect(decision.status).toBe(200);
    const revised = await request(first, plan + '/suggestion?wordGoal=1200');
    expect(revised.data.deadlineDay > suggested.data.deadlineDay).toBe(true);
    expect((await request(first, requests + '-v2')).data.requests).toEqual([
      expect.objectContaining({ id: pending.id, state: 'withdrawn' }),
      expect.objectContaining({ id: again.body.request.id, state: 'approved' }),
    ]);
    await first.reload();
    await expect(first.locator('#mz-' + id)).toContainText(title);
    expect((await request(first, plan)).data).toEqual(confirmed);
  } finally { await Promise.all([desk.close(), other.close(), faculty.close()]); }
});
