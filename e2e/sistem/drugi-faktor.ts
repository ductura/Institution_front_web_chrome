import { createHmac } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, type Page } from '@playwright/test';

// ZEL-WEB-SISTEM-2410: since IDE-2FA-SRV-PROVEDBA (SRV #1727) every route of an institution's
// administrator needs a confirmed second factor in the session, else 403 second_factor_required.
// The app has no screen for it yet (IDE-2FA-WEB-LOGIKA), so the administrator of the stack enrols
// and confirms a TOTP factor through the contract's own routes, with the page's session, as the
// screen will. When that screen exists, this step goes through it instead.
//
// The gate is never turned off and no 403 is accepted: the step must end with
// GET /api/v1/auth/second-factor reporting the factor confirmed.

const STATUS = '/api/v1/auth/second-factor';
const STEP_MS = 30_000;

type SecondFactorStatus = {
  required: boolean;
  totp: 'active' | 'pending' | 'none';
  webauthn: boolean;
  confirmed: boolean;
  locked: boolean;
};

/**
 * The enrolled secret of the stack's administrator and the last time step whose code was used,
 * outside the repo and outside the test output (the server keeps the factor between runs of a
 * local stack). The secret belongs to the throwaway stack only.
 */
const stateFile = join(tmpdir(), 'ductura-sistem-drugi-faktor.json');
type SavedState = { secret: string; lastStep: number };

function readState(): SavedState | null {
  if (!existsSync(stateFile)) return null;
  try {
    const parsed = JSON.parse(readFileSync(stateFile, 'utf8')) as Partial<SavedState>;
    return typeof parsed.secret === 'string' && typeof parsed.lastStep === 'number' ? { secret: parsed.secret, lastStep: parsed.lastStep } : null;
  } catch {
    return null;
  }
}

function writeState(state: SavedState) {
  writeFileSync(stateFile, JSON.stringify(state), { mode: 0o600 });
}

function base32(secret: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of secret.replace(/=+$/u, '')) {
    const index = alphabet.indexOf(char);
    if (index < 0) throw new Error('drugi faktor: tajna nije base32');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
    }
  }
  return Buffer.from(bytes);
}

/** RFC 6238 code (HMAC-SHA1, 6 digits) of one 30 s time step. */
export function totpCode(secret: Buffer, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', secret).update(counter).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const binary = mac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

/**
 * A code for a time step later than every step used before: the server refuses a step it has
 * already accepted (replay guard), and each refusal counts towards its 15-minute lock.
 */
async function freshCode(secret: string, lastStep: number): Promise<{ code: string; step: number }> {
  let step = Math.floor(Date.now() / STEP_MS);
  if (step <= lastStep) {
    await new Promise((done) => setTimeout(done, (lastStep + 1) * STEP_MS - Date.now() + 250));
    step = Math.floor(Date.now() / STEP_MS);
  }
  return { code: totpCode(base32(secret), step), step };
}

async function post(page: Page, path: string, body: unknown): Promise<{ status: number; json: unknown }> {
  return page.evaluate(async ({ path, body }) => {
    const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const text = await response.text();
    let json: unknown = null;
    try { json = text === '' ? null : JSON.parse(text); } catch { /* not JSON */ }
    return { status: response.status, json };
  }, { path, body });
}

async function readStatus(page: Page): Promise<SecondFactorStatus | null> {
  const response = await page.request.get(STATUS);
  // A server from before IDE-2FA-SRV-RUTE (an older pin) has no gate and no route.
  if (response.status() === 404) return null;
  await expect(response, `${STATUS}`).toBeOK();
  return (await response.json()) as SecondFactorStatus;
}

/** Confirms the signed-in administrator's second factor in this session, as the gate asks. */
export async function confirmSecondFactor(page: Page) {
  const status = await readStatus(page);
  if (status === null || !status.required || status.confirmed) return;
  expect(status.locked, 'drugi faktor administratora je zaključan (15 min); stog treba ponovo podići').toBe(false);

  if (status.totp === 'active') {
    const saved = readState();
    if (saved === null) throw new Error(`drugi faktor: administrator stoga već ima TOTP, a tajna nije u ${stateFile}; stog treba ponovo podići`);
    const { code, step } = await freshCode(saved.secret, saved.lastStep);
    const verified = await post(page, '/api/v1/auth/totp/verify', { code });
    writeState({ secret: saved.secret, lastStep: step });
    expect(verified.status, 'POST /api/v1/auth/totp/verify').toBe(200);
  } else {
    // 'none' or an unfinished 'pending': a new enrolment replaces the pending one.
    const started = await post(page, '/api/v1/auth/totp/enrolment', {});
    expect(started.status, 'POST /api/v1/auth/totp/enrolment (503 = stog nema DUCTURA_TOTP_KEY)').toBe(200);
    const { secret } = started.json as { secret: string };
    writeState({ secret, lastStep: -1 });
    const { code, step } = await freshCode(secret, -1);
    const confirmed = await post(page, '/api/v1/auth/totp/enrolment/confirm', { code });
    writeState({ secret, lastStep: step });
    expect(confirmed.status, 'POST /api/v1/auth/totp/enrolment/confirm').toBe(200);
  }

  const after = await readStatus(page);
  expect(after, STATUS).toMatchObject({ totp: 'active', confirmed: true });
}
