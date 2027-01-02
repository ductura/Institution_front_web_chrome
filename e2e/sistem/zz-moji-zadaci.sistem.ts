import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { demoStudentHome, demoTeacherHome, webOrigin } from './stog';
import { dismissGuide, signInDemoStudent, signInThroughPreloader, signInUnenrolledStudent } from './student';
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
    const courseName = 'Kolegij ' + randomUUID().slice(0, 8);
    const { assignmentId: id, code, courseId } = await createFreshAssignment(teacher, { title, courseName });
    const account = await signInUnenrolledStudent(first);
    await enrolFirstCourseAndStartWork(first, code, id);
    const paragraph = 'Primjer teksta za provjeru pregleda rada.';
    await dismissGuide(first);
    await first.getByRole('textbox', { name: 'Tekst rada', exact: true }).click();
    const commit = first.waitForResponse(r => {
      if (!r.url().endsWith('/api/v1/evidence/commit') || r.request().method() !== 'POST' || [202, 426].includes(r.status())) return false;
      const snapshot = r.request().postDataJSON()?.document;
      return typeof snapshot === 'string' && Buffer.from(snapshot, 'base64').toString('utf8').includes(paragraph);
    }, { timeout: 30000 });
    await first.keyboard.insertText(paragraph);
    expect((await commit).status()).toBe(200);
    await expect(first.locator('footer[aria-label="Stanje rada"] [data-tone]').first())
      .toHaveText('Spremljeno na poslužitelju', { timeout: 30000 });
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
    const capture = async (page: Page, width: number, state = '') => {
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.evaluate(async () => {
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        await Promise.allSettled(document.getAnimations().filter(a => a.playState === "running" && a.effect?.getTiming().iterations === 1 && Number(a.effect.getComputedTiming().endTime) < 1500).map(a => a.finished));
      });
      await page.screenshot({ path: info.outputPath('zadaci-' + state + width + '.png'), animations: 'disabled' });
      const measure = await page.evaluate(() => {
        const root = document.documentElement;
        const overflow = root.scrollWidth - root.clientWidth;
        const outside = Array.from(document.querySelectorAll('body *')).filter(el => el.getBoundingClientRect().right > root.clientWidth + 1)
          .map(el => [el.tagName, el.getAttribute('class')?.slice(0, 80), Math.round(el.getBoundingClientRect().right)]).slice(0, 16);
        return { overflow, outside };
      });
      expect.soft(measure.overflow, String(width) + ' px ' + JSON.stringify(measure.outside)).toBeLessThanOrEqual(1);
    };
    const excerpt = first.locator("#mz-zadatak summary").filter({ hasText: "Zadnji odlomci rada" });
    await excerpt.click();
    await expect(first.locator('#mz-zadatak [data-sheet="text"]')).toContainText(paragraph, { timeout: 15000 });
    await expect(first.locator('#mz-zadatak [data-sheet="text"]')).toBeVisible();
    await excerpt.click();
    await first.evaluate(() => window.scrollTo(0, 0));
    await capture(first, 1440);
    const search = first.getByRole('searchbox', { name: 'Traži zadatke' });
    await search.fill('Nema takvog zadatka ' + id);
    await expect(row).toBeHidden();
    await capture(first, 1440, 'prazno-');
    await search.fill(title);
    await expect(row).toBeVisible();
    await search.press('Escape');
    await expect(search).toHaveValue('');
    for (const tab of ['Predano', 'Skice', 'Za predaju']) {
      const pick = first.getByRole('button', { name: new RegExp(tab) }).and(first.locator('[aria-pressed]')).filter({ visible: true }).first();
      await pick.click();
      await expect(pick).toHaveAttribute('aria-pressed', 'true');
    }
    await button(first, 'Filtri').click();
    await button(first, 'Započeto').click();
    await first.getByText('Spremi kombinaciju', { exact: true }).click();
    await first.getByLabel('Naziv kombinacije').fill('Moji započeti radovi');
    await button(first, 'Spremi filtar').click();
    await button(first, 'Ukloni filtre').click();
    // The panel stays open after a saved combination, so the results can be checked beside it.
    await button(first, 'Moji započeti radovi').click();
    await expect(button(first, 'Započeto')).toHaveAttribute('aria-pressed', 'true');
    const late = button(first, 'Rok je prošao');
    await late.hover();
    await expect(row).toBeHidden();
    await button(first, 'Sva stanja').hover();
    await expect(row).toBeVisible();
    await late.click();
    await first.keyboard.press('Escape');
    await expect(row).toBeHidden();
    await button(first, 'Filtri').click();
    await button(first, 'Ukloni filtre').click();
    await button(first, 'Gotovo').click();
    await expect(row).toBeVisible();
    for (const [menu, item] of [['Filtri', 'Svi kolegiji'], ['Način poretka, Poredaj', 'Po nazivu']] as const) {
      await button(first, menu).click();
      // Course sits in a fold of its own until opened.
      if (menu === 'Filtri') await first.locator('summary').filter({ hasText: item }).click();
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
      if (mode === 'Kalendar') {
        const calendar = first.getByRole('region', { name: 'Kalendar rokova' });
        for (const label of ['Sljedeći mjesec', 'Prethodni mjesec', 'Danas']) {
          await calendar.getByRole('button', { name: label, exact: true }).click();
        }
      }
    }
    const panel = await detail(first, id);
    await expect(panel.getByRole('heading', { name: title })).toBeVisible();
    await panel.getByRole('button', { name: 'Otvori upute' }).click();
    const dialog = first.getByRole('dialog').filter({ visible: true });
    await expect(dialog).toContainText('Ogledni opis zadatka.');
    await first.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await panel.getByRole('button', { name: /Dodaj korake/ }).click();
    const input = panel.getByRole('textbox', { name: 'Novi korak' });
    await panel.getByRole('button', { name: 'Predloži korake do roka' }).click();
    await expect(panel).toContainText('Zadatak nema zadan broj riječi');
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
    await button(first, 'Prikaz').click();
    await button(first, 'Mreža').click();
    await first.keyboard.press('Escape');
    await expect(display).toHaveAttribute('data-view', 'Mreža');
    await signInDemoStudent(second, account);
    await expect(second.locator('#mz-' + id)).toContainText(title);
    await expect(second.locator('[data-task-layout][data-view]')).toHaveAttribute('data-view', 'Popis');
    await expect(display).toHaveAttribute('data-view', 'Mreža');
    const week = second.getByRole('region', { name: 'Tjedni pregled rokova' });
    await expect(week).toBeInViewport();
    await week.getByRole('button', { name: 'Sljedeći tjedan' }).click();
    await week.getByRole('button', { name: 'Danas' }).click();
    await week.getByRole('button', { name: 'Mjesec' }).click();
    await expect(week.getByRole('group', { name: 'Dani u mjesecu' })).toBeVisible();
    await week.getByRole('button', { name: 'Tjedan', exact: true }).click();
    await button(second, 'Prikaz').click();
    await button(second, 'Vremenska crta').click();
    await second.keyboard.press('Escape');
    await expect(second.getByRole('button', { name: new RegExp(title) }).and(second.locator('[title][aria-pressed]')).first()).toBeInViewport();
    await button(second, 'Prikaz').click();
    await button(second, 'Sažeto').click();
    await button(second, 'Gotovo').click();
    await expect(week).toBeVisible();
    await expect(second.locator('#mz-' + id)).toHaveAttribute('aria-expanded', 'false');
    await capture(second, 390);
    const mobile = await detail(second, id);
    await mobile.getByRole('button', { name: 'Pregled rada', exact: true }).click();
    const preview = second.getByRole('dialog').filter({ visible: true });
    await expect(preview).toContainText(paragraph, { timeout: 15000 });
    await capture(second, 390, 'pregled-');
    await second.keyboard.press('Escape');
    await expect(preview).toHaveCount(0);
    await mobile.getByRole('button', { name: 'Moj plan', exact: true }).click();
    const personal = second.getByRole('dialog', { name: 'Moj plan' });
    await expect(personal.getByRole('button', { name: 'Koraci', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await capture(second, 390, 'koraci-');
    await personal.getByRole('button', { name: '+ Dodaj privatni korak' }).tap();
    const privateStep = personal.getByRole('textbox', { name: 'Naziv koraka' });
    await privateStep.fill('Lokalni korak');
    const done = personal.getByRole('checkbox', { name: 'Dovršeno, Lokalni korak' });
    const target = done.locator('..');
    const box = await target.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    await target.tap({ position: { x: 4, y: 4 } });
    await expect(done).toBeChecked();
    // Ticking saves at once: the only "Gotovo" is the footer button that closes the dialog.
    await expect(personal.getByRole('button', { name: 'Gotovo' })).toHaveCount(1);
    const close = personal.locator('footer').getByRole('button', { name: 'Gotovo' });
    expect((await close.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await capture(second, 390, 'privatni-korak-');
    expect((await request(first, plan)).data).toEqual(before);
    await personal.getByRole('button', { name: 'Bilješke', exact: true }).click();
    await personal.getByLabel('Privatna bilješka').fill('Samo na mobitelu');
    await personal.getByLabel('Prioritet').selectOption('1');
    await personal.getByRole('button', { name: 'Rokovi i cilj', exact: true }).click();
    await personal.getByLabel('Dnevni cilj u riječima').fill('300');
    await personal.getByRole('button', { name: 'Sutra u 9' }).click();
    const download = second.waitForEvent('download');
    await personal.getByRole('button', { name: 'Podsjetnik', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('moj-plan.ics');
    await second.screenshot({ path: info.outputPath('zadaci-plan.png') });
    await personal.getByRole('button', { name: 'Zatvori', exact: true }).click();
    const reminder = week.getByRole('button', { name: new RegExp('Podsjetnik, ' + title) });
    // Tomorrow may be the first day of the following week in Zagreb.
    if (!(await reminder.count())) await week.getByRole('button', { name: 'Sljedeći tjedan' }).click();
    await expect(reminder).toBeVisible();
    await second.reload();
    await detail(second, id);
    await mobile.getByRole('button', { name: 'Moj plan', exact: true }).click();
    await expect(personal.getByRole('button', { name: 'Koraci', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(privateStep).toHaveValue('Lokalni korak');
    await expect(personal.getByRole('checkbox', { name: 'Dovršeno, Lokalni korak' })).toBeChecked();
    await personal.getByRole('button', { name: 'Bilješke', exact: true }).click();
    await expect(personal.getByLabel('Privatna bilješka')).toHaveValue('Samo na mobitelu');
    await expect(personal.getByLabel('Prioritet')).toHaveValue('1');
    await personal.getByRole('button', { name: 'Rokovi i cilj', exact: true }).click();
    await expect(personal.getByLabel('Dnevni cilj u riječima')).toHaveValue('300');
    await personal.getByRole('button', { name: 'Zatvori', exact: true }).click();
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
    await expect(first.locator('#mz-zadatak [data-sheet="text"]')).toContainText(paragraph);
    await capture(first, 820);
    const planButton = first.getByRole('button', { name: 'Moj plan', exact: true });
    await expect(planButton).toHaveCount(1);
    await planButton.click();
    const local = first.getByRole('dialog', { name: 'Moj plan' });
    await expect(local.getByRole('button', { name: 'Koraci', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(local.getByRole('textbox', { name: 'Naziv koraka' })).toHaveCount(0);
    await local.getByRole('button', { name: 'Bilješke', exact: true }).click();
    await expect(local.getByLabel('Privatna bilješka')).toHaveValue('');
    await capture(first, 820, 'biljeske-');
    await local.getByRole('button', { name: 'Zatvori', exact: true }).click();
    const tablet = first.locator('#mz-zadatak');
    const warning = tablet.getByText(/Promjene plana nisu spremljene/);
    const day = suggested.data.today;
    const tomorrow = new Date(day + 'T00:00:00Z');
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const remoteDay = tomorrow.toISOString().slice(0, 10);
    const simultaneous = [{ ...confirmed.steps[0], day: remoteDay }];
    await desk.setOffline(true);
    try {
      await tablet.getByRole('checkbox', { name: step }).click();
      await expect(warning).toBeVisible({ timeout: 15000 });
      await expect(tablet.getByRole('checkbox', { name: step })).toHaveAttribute('aria-checked', 'false');
      await capture(first, 820, 'bez-veze-');
      expect((await request(second, plan)).data).toEqual(confirmed);
      expect(await first.evaluate(async path => {
        try { await fetch(path, { cache: 'no-store' }); return false; } catch { return true; }
      }, plan)).toBe(true);
      // The phone changes a different field while the tablet's unchecked step is offline.
      const remote = await request(second, plan, 'PUT', {
        expectedStateVersion: confirmed.stateVersion, steps: simultaneous,
      });
      expect(remote.status).toBe(200);
      expect((await request(second, plan)).data.steps).toEqual(simultaneous);
    } finally { await desk.setOffline(false); }
    await expect(warning).toHaveCount(0, { timeout: 15000 });
    expect((await request(second, plan)).data.steps).toEqual([{ ...before.steps[0], day: remoteDay }]);
    await tablet.getByRole('button', { name: /Uredi korake/ }).click();
    // The day is a button with the date in words; it unfolds the shared calendar.
    const inWords = (value: string) => new Intl.DateTimeFormat('hr-HR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'));
    const stepDay = (value: string) => ({ name: 'Dan rada za korak: ' + step + ', ' + inWords(value), exact: true });
    await expect(tablet.getByRole('button', stepDay(remoteDay))).toBeVisible();
    const retry = first.waitForResponse(r => r.url().endsWith(plan) && r.request().method() === 'PUT');
    await tablet.getByRole('button', stepDay(remoteDay)).click();
    const calendar = tablet.getByRole('dialog', { name: 'Dan rada za korak: ' + step, exact: true });
    await calendar.locator('[data-day="' + remoteDay + '"]').press('ArrowLeft');
    await calendar.locator('[data-day="' + day + '"]').click();
    expect((await retry).status()).toBe(200);
    await expect(warning).toHaveCount(0);
    const recovered = (await request(second, plan)).data;
    expect(recovered.steps).toEqual([{ ...before.steps[0], done: false, day }]);
    const filing = { kind: 'extension', reasonId: 'technical', note: 'Ogledni zahtjev', proposedAt: new Date(Date.now() + 32 * 86400000).toISOString(), requestKey: randomUUID() };
    const filed = await postFromPage(first, requests, filing);
    expect(filed.status).toBe(201);
    const pending = filed.body.request;
    expect(pending.state).toBe('pending');
    expect((await postFromPage(first, requests, filing)).body.request.id).toBe(pending.id);
    const refused = await postFromPage(first, inbox + '/' + pending.id + '/decision', { decision: 'approve', kind: 'extension' });
    expect(refused.status).toBe(404);
    expect((await request(teacher, inbox + '-v2')).data.requests).toEqual([expect.objectContaining({ id: pending.id, state: 'pending' })]);
    await second.reload();
    const pendingPanel = (await detail(second, id)).getByTestId('produljenje-panel');
    await expect(pendingPanel.getByTestId('produljenje-stanje')).toHaveAttribute('data-state', 'pending');
    const withdrawing = second.waitForResponse(r => r.url().endsWith(requests + '/' + pending.id) && r.request().method() === 'DELETE');
    await pendingPanel.getByRole('button', { name: 'Povuci zahtjev' }).tap();
    const withdrawn = await withdrawing;
    expect(withdrawn.status()).toBe(200);
    expect((await withdrawn.json()).request.state).toBe('withdrawn');
    await expect(pendingPanel.getByTestId('produljenje-poruka')).toContainText('Zahtjev je povučen.');
    await pendingPanel.getByRole('button', { name: 'Zatraži produljenje' }).tap();
    await expect(pendingPanel.getByRole('form')).toBeVisible();
    await pendingPanel.getByRole('button', { name: 'Odustani' }).tap();
    await expect(pendingPanel.getByRole('form')).toHaveCount(0);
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
    expect((await request(first, plan)).data).toEqual(recovered);
    const end = await detail(first, id);
    await expect(end.locator('[data-appearance-element="task-deadline"]')).toContainText(/produljeni rok/i);
    await end.getByRole('button', { name: /Uredi korake/ }).click();
    await expect(end.getByRole('button', stepDay(day))).toBeVisible();
    const removed = first.waitForResponse(r => r.url().endsWith(plan) && r.request().method() === 'PUT');
    await end.getByRole('button', { name: 'Ukloni korak: ' + step }).click();
    expect((await removed).status()).toBe(200);
    expect((await request(second, plan)).data.steps).toEqual([]);
    await end.getByRole('button', { name: 'Gotovo' }).click();
    await end.getByRole('link', { name: /Nastavi pisati/ }).first().click();
    await expect(first).toHaveURL(new RegExp('/student/radni-prostor/' + id));
    await first.goto(demoStudentHome);
    const noticeDue = new Date(Date.now() + 40 * 86400000).toISOString();
    const another = await postFromPage(teacher, '/api/v1/institution/courses/' + courseId + '/assignments', {
      requestKey: randomUUID(), title: 'Analiza izvora', instructions: 'Usporediti izvore.', workType: 'short_paper',
      opensAt: new Date(Date.now() - 3600000).toISOString(), dueAt: noticeDue,
      aiPolicy: 'prohibited', aiPurposes: [], evidenceProfile: 'basic', importAllowed: false, wordMin: null, wordMax: null,
    });
    expect(another.status).toBe(201);
    await first.reload();
    await expect(first.locator('#mz-' + another.body.id)).toBeVisible({ timeout: 15000 });
    await button(first, 'Način poretka, Poredaj').click();
    await button(first, 'Po nazivu').click();
    await first.keyboard.press('Escape');
    const cards = first.locator('button[id^="mz-"][aria-expanded]');
    await expect(cards.first()).toContainText('Analiza izvora');
    await button(first, 'Način poretka, Poredaj').click();
    await button(first, 'Ž → A').click();
    await first.keyboard.press('Escape');
    await expect(cards.first()).toContainText(title);
    await button(first, 'Način poretka, Poredaj').click();
    await button(first, 'Ručno posloži zadatke →').click();
    const down = first.getByRole('button', { name: /^Pomakni dolje:/ }).first();
    await down.click();
    await button(first, 'Gotovo').click();
    await expect(cards.first()).toContainText('Analiza izvora');
    const screens = [[320, 900], [390, 844], [600, 900], [601, 900], [640, 900], [641, 900],
      [768, 900], [820, 1050], [899, 768], [900, 768], [1024, 768], [1180, 768],
      [1210, 768], [1211, 768], [1366, 768], [1440, 900], [1920, 1080]] as const;
    const views: { width:number; height:number; theme:string; mode:string; file:string; heights:number[]; overflow:number }[] = [];
    const capturePair = async (mode: 'Popis' | 'Mreža', prefix: 'popis-' | 'mreza-') => {
      // Only the already signed-in test page changes theme. No settings are saved.
      for (const theme of ['dark','light'] as const) {
        const html = first.locator('html');
        await html.evaluate((root, name) => root.setAttribute('data-theme', name), theme);
        await expect(html).toHaveAttribute('data-theme', theme);
        for (const [width, height] of screens) {
          await first.setViewportSize({ width, height });
          await expect(display).toHaveAttribute('data-view', mode);
          await expect(cards).toHaveCount(2);
          await expect(cards.first()).toBeVisible();
          await expect(cards.first()).toContainText('Analiza izvora');
          await expect(cards.last()).toContainText(title);
          await first.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: 'instant' }));
          const state = theme === 'dark' ? prefix : 'light-' + prefix;
          await capture(first, width, state);
          await expect(html).toHaveAttribute('data-theme', theme);
          const metrics = await cards.evaluateAll(elements => ({
            heights: elements.map(el => el.getBoundingClientRect().height),
            overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          }));
          if (mode === 'Popis' && (width === 390 || width === 820)) {
            for (const h of metrics.heights) expect(h).toBeGreaterThanOrEqual(51);
          }
          views.push({width,height,theme,mode,file:'zadaci-' + state + width + '.png',...metrics});
        }
      }
      await first.locator('html').evaluate(root => root.setAttribute('data-theme', 'dark'));
      if (mode === 'Mreža') expect(views).toHaveLength(4 * screens.length);
    };
    await capturePair('Popis', 'popis-');
    await first.setViewportSize({ width: 390, height: 844 });
    await button(first, 'Prikaz').click();
    await button(first, 'Mreža').click();
    await first.keyboard.press('Escape');
    await expect(display).toHaveAttribute('data-view', 'Mreža');
    await capturePair('Mreža', 'mreza-');
    await first.setViewportSize({ width: 390, height: 844 });
    await first.screenshot({path: info.outputPath('zadaci-grid.png')});
    await expect(cards.first()).toContainText('Analiza izvora');
    await expect(cards.last()).toContainText(title);
    const draft = first.getByRole('link', { name: 'Novi rad', exact: true }).first();
    await expect(draft).toHaveAttribute('href', /\/student\/skica\/nova$/);
    await draft.click();
    await expect(first).toHaveURL(/\/student\/skica\//);
    expect(info.errors).toHaveLength(0);
    writeFileSync(info.outputPath('S001.json'), JSON.stringify({
      screen:'S001', role:'Student', web:process.env.SHA_WEB, server:process.env.SHA_SERVER,
      preloader:process.env.SHA_PRELOADER, run:process.env.GITHUB_RUN_ID,
      fixture: { courseName, title, extendedDue: filing.proposedAt, noticeDue },
      views, conflict:stale.status, withdrawn:withdrawn.status(), decision:decision.status,
      recovered:recovered.steps.length, removed:(await removed).status(),
    }));
  } finally { await Promise.all([desk.close(), other.close(), faculty.close()]); }
});
