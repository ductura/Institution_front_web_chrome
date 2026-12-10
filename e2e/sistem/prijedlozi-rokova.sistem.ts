// NF-A-PRIJEDLOZI-ROKOVA-WEB: the main flow on the local stack (e2e/sistem/README.md). The administrator of the demo
// institution loads two invented proposals the way the faculty's tool does (POST), sees them on "Postavke fakulteta"
// with source and SHA-256, confirms one (it becomes an exam period) and rejects the other (it does not). axe on the card.
import { randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';

import { proposalMessages as t } from '../../packages/app/src/host/admin/faculty-exam-terms/messages.hr';
import { axe } from '../support/axe.js';
import { app, demoInstitutionSlug, webOrigin } from './stog';
import { describePageOnFailure, expectDemoSession, signInThroughPreloader } from './student';

describePageOnFailure();

const settings = app('/ustanova/postavke');
const proposalsApi = '/api/v1/institution/faculty-exam-term-proposals';

const body = (names: [string, string], sha: string) => ({
  schema: 'ductura-local-calendar-proposal/1', timezone: 'Europe/Zagreb', demoOnly: true,
  faculties: [{ key: demoInstitutionSlug, name: 'Izmišljeni fakultet', sourceUrl: 'https://izmisljeni-fakultet.example.invalid/ispiti' }],
  terms: names.map((name, i) => ({
    faculty: demoInstitutionSlug, id: `rok-${i + 1}`, name, startsOn: `2027-0${i + 6}-14`, endsOn: `2027-0${i + 6}-25`,
    kind: 'regular', granularity: 'period', sourceUrl: 'https://izmisljeni-fakultet.example.invalid/ispiti',
  })),
  facultyKey: demoInstitutionSlug, tool: 'izmisljeni-alat/1',
  sources: [{ url: 'https://izmisljeni-fakultet.example.invalid/ispiti', sha256: sha, fetchedAt: '2026-12-01T08:00:00.000Z' }],
});

async function load(page: Page, payload: unknown) {
  const result = await page.evaluate(async ({ path, data }) => {
    const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    return { status: response.status, text: await response.text() };
  }, { path: proposalsApi, data: payload });
  expect(result.status, `Učitavanje prijedloga: ${result.text}`).toBeLessThan(300);
}

test('NF-A-PRIJEDLOZI-ROKOVA-WEB: administrator potvrđuje jedan prijedlog roka, a drugi odbija', async ({ page }) => {
  const id = randomUUID().slice(0, 8);
  const [keep, drop] = [`Izmišljeni ljetni rok ${id}`, `Izmišljeni jesenski rok ${id}`];
  const sha = Array.from({ length: 64 }, (_, i) => '0123456789abcdef'[(i * 7 + id.charCodeAt(i % 8)) % 16]).join('');

  await signInThroughPreloader(page, 'sim:nastavnik:demo-admin@demo.ductus.test');
  await expect(page).toHaveURL(`${webOrigin}${app('/ustanova')}`);
  await expectDemoSession(page, 'institution_admin');
  await page.goto(settings);
  await load(page, body([keep, drop], sha));
  await page.reload();

  const card = page.locator('[data-exam-term-proposals]');
  await expect(card.getByText(keep)).toBeVisible();
  await expect(card.getByText(drop)).toBeVisible();
  await expect(card.getByText(sha).first()).toBeVisible();
  await axe(page);

  await card.getByRole('button', { name: t.confirmAria(keep) }).click();
  await expect(page.getByRole('status').filter({ hasText: t.confirmed(keep) })).toBeVisible();
  await expect(card.getByText(keep)).toHaveCount(0);

  await card.getByRole('button', { name: t.rejectAria(drop) }).click();
  await expect(page.getByRole('dialog', { name: t.rejectTitle })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: t.rejectConfirm, exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: t.rejected(drop) })).toBeVisible();
  await expect(card.getByText(drop)).toHaveCount(0);

  await page.reload();
  await expect(page.locator('[data-exam-term-proposals]').getByText(drop)).toHaveCount(0);
});
