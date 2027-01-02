import { expect, type Page } from '@playwright/test';
import { webOrigin } from './stog';

/** Reviewers can replay the signed history up to a submission. */
export async function submitForReplay(page: Page, documentId: string, revision: number) {
  await page.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
  const checks = page.getByRole('dialog', { name: 'Predaj rad', exact: true });
  await checks.getByRole('button', { name: 'Spremi izjavu' }).click();
  const confirmation = checks.getByRole('checkbox', { name: 'Potvrđujem izjavu', exact: true });
  await expect(checks.getByText('Izjava o pomoći je spremljena na poslužitelju.')).toBeVisible();
  await expect(confirmation).toBeEnabled();
  await confirmation.click();
  await expect(confirmation).toBeChecked();
  await checks.getByRole('button', { name: 'Potvrdi predaju', exact: true }).click();
  const [submitted] = await Promise.all([
    page.waitForResponse(r => r.url() === webOrigin + '/api/v1/submission/v4' && r.request().method() === 'POST'),
    page.getByRole('dialog', { name: 'Predati rad?' }).getByRole('button', { name: 'Predaj rad', exact: true }).click(),
  ]);
  expect(submitted.status()).toBe(200);
  expect(await submitted.json()).toMatchObject({ status: 'submitted', receipt: { payload: { documentId, revision } } });
  await expect(page.getByRole('heading', { name: /^Predano / })).toBeVisible({ timeout: 30_000 });
}
