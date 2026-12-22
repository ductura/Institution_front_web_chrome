// NF-A-PRIJEDLOZI-ROKOVA-WEB: the main flow on the local stack (e2e/sistem/README.md). The administrator of the demo
// institution loads two invented proposals the way the faculty's tool does (POST), sees them on "Postavke fakulteta"
// with source and SHA-256, confirms one (it becomes an exam period) and rejects the other (it does not). axe on the card.
// NF-A-PRIJEDLOZI-ROKOVA-WEB: the main flow in a real browser on the local stack (e2e/sistem/README.md). Sign-in and
// the page are real; the three proposal routes are answered by the test, because the server pinned in pins.json
// predates SRV-ROK-PRIJEDLOZI (#1267) and the page's one contract is the generated one. The administrator sees two
// invented proposals with source and SHA-256, confirms one and rejects the other (through the dialog); axe on the card.
import { expect, test } from '@playwright/test';

import { proposalMessages as t } from '../../packages/app/src/host/institution/faculty-exam-terms/messages.hr';
import { axe } from '../support/axe.js';
import { app, webOrigin } from './stog';
import { describePageOnFailure, expectDemoSession, signInThroughPreloader } from './student';

describePageOnFailure();

const settings = app('/ustanova/postavke-fakulteta');
const api = '**/api/v1/institution/faculty-exam-term-proposals**';
const sha = (c: string) => c.repeat(64);
const row = (n: number, name: string, c: string) => ({
  proposalId: `00000000-0000-4000-8000-00000000000${n}`, name, startsOn: `2027-0${n + 5}-14`, endsOn: `2027-0${n + 5}-25`, kind: 'regular',
  granularity: 'period', parent: null, scopeNote: null, sourceUrl: 'https://izmisljeni-fakultet.example.invalid/ispiti',
  sourceSha256: sha(c), fetchedAt: '2026-12-01T08:00:00.000Z', tool: 'izmisljeni-alat/1', loadedAt: '2026-12-01T09:00:00.000Z',
});

test('NF-A-PRIJEDLOZI-ROKOVA-WEB: administrator potvrđuje jedan prijedlog roka, a drugi odbija', async ({ page }) => {
  const [keep, drop] = ['Ogledni ljetni rok', 'Ogledni jesenski rok'];
  let pending = [row(1, keep, 'a'), row(2, drop, 'b')];
  const decisions: string[] = [];
  await page.route(api, async (route) => {
    const { pathname } = new URL(route.request().url());
    const m = /\/faculty-exam-term-proposals\/([^/]+)\/(confirm|reject)$/.exec(pathname);
    if (m === null) return route.request().method() === 'GET' ? route.fulfill({ json: { proposals: pending } }) : route.fulfill({ status: 404, json: {} });
    if (!pending.some((p) => p.proposalId === m[1])) return route.fulfill({ status: 404, json: {} });
    decisions.push(`${m[2]} ${m[1]}`);
    pending = pending.filter((p) => p.proposalId !== m[1]);
    return m[2] === 'confirm' ? route.fulfill({ json: { termId: '00000000-0000-4000-8000-0000000000aa' } }) : route.fulfill({ status: 204 });
  });

  await signInThroughPreloader(page, 'sim:nastavnik:demo-admin@demo.ductus.test');
  await expect(page).toHaveURL(`${webOrigin}${app('/ustanova/pregled')}`);
  await expectDemoSession(page, 'institution_admin');
  await page.goto(settings);

  const card = page.locator('[data-exam-term-proposals]');
  await expect(card.getByText(keep)).toBeVisible();
  await expect(card.getByText(drop)).toBeVisible();
  await expect(card.getByText(sha('a').match(/.{8}/g)!.join(' '))).toBeVisible();
  await axe(page);

  await card.getByRole('button', { name: t.confirmAria(keep) }).click();
  await expect(page.getByRole('dialog', { name: t.confirmTitle })).toBeVisible();
  expect(decisions).toHaveLength(0);
  await page.getByRole('button', { name: t.confirmConfirm, exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: t.confirmed(keep) })).toBeVisible();
  await expect(card.getByText(keep, { exact: true })).toHaveCount(0);

  await card.getByRole('button', { name: t.rejectAria(drop) }).click();
  await expect(page.getByRole('dialog', { name: t.rejectTitle })).toBeVisible();
  expect(decisions).toHaveLength(1);
  await axe(page);
  await page.getByRole('button', { name: t.rejectConfirm, exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: t.rejected(drop) })).toBeVisible();
  await expect(card.getByText(t.empty)).toBeVisible();
  expect(decisions).toEqual(['confirm 00000000-0000-4000-8000-000000000001', 'reject 00000000-0000-4000-8000-000000000002']);
});
