import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';

import { expect, test, type Browser, type Page } from '@playwright/test';

import {
  EDITOR, PARAGRAPHS, PARAGRAPHS_OR_PLACEHOLDERS, REFERENCE_MS, WORDS_PER_PARAGRAPH, calibrate, installOpenProbe, installSlowdown,
  keystrokeToPaint, longParagraphs, median, normalised, readInputProbe, readOpen, startInputProbe, stats,
} from './perf-mjera';
import { demoTeacherHome, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, expectDemoSession, signInDemoStudent, signInThroughPreloader, signInUnenrolledStudent, type FreshStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork } from './svjez-zadatak';

describePageOnFailure();

// CI-PERF-BUDZET (Daniel 13. 12.): the speed budget as a gate. On the real stack (sistem.yml, so on every
// train and in ci-ok) a work of about 15 000 invented words is opened and typed in three times, each time
// in a fresh browser context (no local journal, the work comes from the server). Per repetition: the open
// time (navigation start -> the editor shows the whole document) and the p95 of keydown -> paint while
// typing. Both are also scaled to a reference runner by the calibration of perf-mjera.ts
// (`otvaranjeNormMs`, `unosP95NormMs`): runners differ by about 1.5x, and the budget gates the scaled figures. The median of the three goes to test-results/sistem/perf-budzet.json; the step "Proračun brzine"
// of sistem.yml compares it with e2e/sistem/perf-budzet.json (scripts/ci/perf-budzet.mjs) and fails the
// job when a budget is exceeded. This test only measures and checks that the measurement is whole.

const REPETITIONS = 3;
const BURSTS = 4;
const CHARS_PER_BURST = 30;
const KEY_DELAY_MS = 70;
const PAUSE_MS = 900;
// ASCII only: for š, č, ž Playwright sends insertText without a keydown, which would not be measured.
const SAMPLE = 'Invented sentence about compost and soil moisture that is typed slowly. ';
/** The open counts as done at 98 % of the paragraphs (the first may merge with the empty starting one). */
const OPEN_AT = Math.floor(PARAGRAPHS * 0.98);

function slowdownMs(name: string): number {
  const raw = process.env[name] ?? '0';
  const value = Number(raw === '' ? '0' : raw);
  if (!Number.isInteger(value) || value < 0 || value > 5000) throw new Error(`${name} mora biti cijeli broj od 0 do 5000 ms, a ne ${raw}`);
  return value;
}
const slowdown = { inputMs: slowdownMs('PERF_BUDZET_USPORI_UNOS_MS'), openMs: slowdownMs('PERF_BUDZET_USPORI_OTVARANJE_MS') };

const saved = (page: Page) => page.locator('footer[aria-label="Stanje rada"]').locator('[data-tone]').first();

/** The student fills the fresh work with the long document by one paste and waits for the server's confirmation. */
async function fillLongDocument(student: Page, marker: string) {
  const editor = student.getByRole('textbox', { name: 'Tekst rada', exact: true });
  // A fresh account can see the first-use tour after enrolment, before the setup paste.
  await student.addLocatorHandler(student.getByRole('button', { name: 'Preskoči vodič', exact: true }), async skip => skip.click());
  await editor.click();
  const html = longParagraphs(PARAGRAPHS, marker).map((p) => `<p>${p}</p>`).join('');
  const [commit] = await Promise.all([
    student.waitForResponse((response) => {
      if (response.url() !== `${webOrigin}/api/v1/evidence/commit` || response.request().method() !== 'POST'
        || [202, 426].includes(response.status())) return false;
      const document = response.request().postDataJSON()?.document;
      return typeof document === 'string' && Buffer.from(document, 'base64').toString('utf8').includes(marker);
    }, { timeout: 90_000 }),
    student.locator(EDITOR).first().evaluate((el, pasted) => {
      // A synthetic paste carries its own clipboard data, so it needs no clipboard permission in headless mode.
      const data = new DataTransfer();
      data.setData('text/html', pasted);
      data.setData('text/plain', pasted.replace(/<\/p><p>/g, '\n').replace(/<[^>]+>/g, ''));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    }, html),
  ]);
  expect(commit.status(), 'Spremanje dugog rada').toBe(200);
  await expect(saved(student)).toHaveText('Spremljeno na poslužitelju', { timeout: 60_000 });
}

type Repetition = {
  kalibracijaMs: number; otvaranjeNormMs: number; unosP95NormMs: number;
  otvaranjeMs: number; unosP95Ms: number; unosP50Ms: number; obradaP95Ms: number; rijeci: number; izmjereno: number; utipkano: number;
};

/** One repetition in a fresh context: open the work from the server, then type in the middle of it. */
async function measureOnce(browser: Browser, workPath: string, account: FreshStudent): Promise<Repetition> {
  const context = await browser.newContext({ baseURL: webOrigin, viewport: { width: 1440, height: 900 } });
  try {
    // The runner's speed first, on an empty page of the same browser, before the slowdown (if any) is installed.
    const kalibracijaMs = Math.round((await calibrate(context)) * 10) / 10;
    await installOpenProbe(context, OPEN_AT);
    await installSlowdown(context, slowdown);
    const page = await context.newPage();
    await signInDemoStudent(page, account);
    await page.goto(workPath);
    const editor = page.locator(EDITOR).first();
    await expect.poll(() => readOpen(page), { timeout: 60_000, message: 'rad se otvorio s cijelim dokumentom' }).not.toBeNull();
    const otvaranjeMs = (await readOpen(page))!;
    await dismissGuide(page);
    // A placeholder stands for one paragraph of WORDS_PER_PARAGRAPH words (ED-DJELOMICNO-CRTANJE).
    const rijeci = await editor.evaluate((el, perParagraph) => (el.textContent ?? '').split(/\s+/).filter(Boolean).length
      + el.querySelectorAll('.long-chapter-placeholder').length * perParagraph, WORDS_PER_PARAGRAPH);
    expect(rijeci, 'dokument od oko 15 000 riječi').toBeGreaterThan(PARAGRAPHS * WORDS_PER_PARAGRAPH * 0.93);

    // Typing in the middle of a long document is the typical case; the open settles first.
    await editor.locator(PARAGRAPHS_OR_PLACEHOLDERS).nth(Math.floor(PARAGRAPHS / 2)).click();
    await page.keyboard.press('End');
    await page.waitForTimeout(2500);
    await startInputProbe(page);
    let utipkano = 0;
    for (let b = 0; b < BURSTS; b++) {
      const text = SAMPLE.repeat(2).slice(b * 3, b * 3 + CHARS_PER_BURST);
      await page.keyboard.type(text, { delay: KEY_DELAY_MS });
      utipkano += text.length;
      await page.waitForTimeout(PAUSE_MS);
    }
    const probe = await readInputProbe(page);
    const paint = stats(keystrokeToPaint(probe));
    const processing = stats(probe.events.map((e) => e.processing));
    // Every typed character must be measured, or the p95 would be of a part of the typing.
    expect(paint.count, 'izmjereni pritisci tipki').toBeGreaterThanOrEqual(Math.floor(utipkano * 0.9));
    // The typed text reaches the server before the context closes, so the next open reads it from there.
    await expect(saved(page)).toHaveText('Spremljeno na poslužitelju', { timeout: 60_000 });
    return {
      kalibracijaMs, otvaranjeNormMs: normalised(otvaranjeMs, kalibracijaMs), unosP95NormMs: normalised(paint.p95, kalibracijaMs),
      otvaranjeMs: Math.round(otvaranjeMs), unosP95Ms: paint.p95, unosP50Ms: paint.p50, obradaP95Ms: processing.p95, rijeci, izmjereno: paint.count, utipkano };
  } finally {
    await context.close();
  }
}

test('CI-PERF-BUDZET: otvaranje rada od oko 15 000 riječi i kašnjenje unosa, medijan triju ponavljanja', async ({ browser }, testInfo) => {
  test.setTimeout(420_000);
  const runId = randomUUID().slice(0, 8);
  const marker = `perf-budzet-${runId}`;
  const teacherContext = await browser.newContext({ baseURL: webOrigin });
  const studentContext = await browser.newContext({ baseURL: webOrigin });
  let workPath = '';
  let account!: FreshStudent;
  try {
    const teacher = await teacherContext.newPage();
    const student = await studentContext.newPage();
    const { assignmentId, code } = await test.step('Nastavnik stvara ogledni kolegij, zadatak i kod', async () => {
      await signInThroughPreloader(teacher, 'demo-teacher');
      await expect(teacher).toHaveURL(`${webOrigin}${demoTeacherHome}`);
      await expectDemoSession(teacher, 'teacher');
      return createFreshAssignment(teacher, { courseName: `Ogledni kolegij PERF ${runId}`, title: `Ogledni dugi rad PERF ${runId}` });
    });
    await test.step('Student se upisuje, započinje rad i lijepi dokument od oko 15 000 riječi', async () => {
      account = await signInUnenrolledStudent(student);
      workPath = await enrolFirstCourseAndStartWork(student, code, assignmentId);
      await fillLongDocument(student, marker);
    });
  } finally {
    await Promise.all([teacherContext.close(), studentContext.close()]);
  }

  const ponavljanja: Repetition[] = [];
  for (let i = 1; i <= REPETITIONS; i++) {
    ponavljanja.push(await test.step(`Ponavljanje ${i}/${REPETITIONS}: otvaranje i tipkanje`, () => measureOnce(browser, workPath, account)));
  }

  const metrics = ['otvaranjeNormMs', 'unosP95NormMs', 'kalibracijaMs', 'otvaranjeMs', 'unosP95Ms', 'unosP50Ms', 'obradaP95Ms'] as const;
  const medijan = Object.fromEntries(metrics.map((m) => [m, median(ponavljanja.map((r) => r[m]))])) as Record<(typeof metrics)[number], number>;
  // Noise: the spread of the three repetitions relative to their median (0.1 = 10 %).
  const sum = Object.fromEntries(metrics.map((m) => {
    const values = ponavljanja.map((r) => r[m]);
    return [m, medijan[m] === 0 ? 0 : Math.round(((Math.max(...values) - Math.min(...values)) / medijan[m]) * 1000) / 1000];
  }));
  const result = {
    format: 'ductura-perf-budzet-v1',
    measuredAt: new Date().toISOString(),
    sha: { web: process.env.SHA_WEB ?? null, server: process.env.SHA_SERVER ?? null, preloader: process.env.SHA_PRELOADER ?? null },
    runUrl: process.env.RUN_URL ?? null,
    runner: { cpu: cpus()[0]?.model ?? null, jezgri: cpus().length, referentnaKalibracijaMs: REFERENCE_MS },
    dokument: { odlomaka: PARAGRAPHS, rijeci: Math.min(...ponavljanja.map((r) => r.rijeci)) },
    tipkanje: { naleta: BURSTS, znakovaPoNaletu: CHARS_PER_BURST, razmakTipkiMs: KEY_DELAY_MS, stankaMs: PAUSE_MS },
    usporenje: { unosMs: slowdown.inputMs, otvaranjeMs: slowdown.openMs },
    ponavljanja,
    medijan,
    sum,
  };
  const dir = testInfo.project.outputDir;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'perf-budzet.json'), `${JSON.stringify(result, null, 2)}\n`);
  await testInfo.attach('perf-budzet.json', { body: JSON.stringify(result, null, 2), contentType: 'application/json' });
  console.log(JSON.stringify(result, null, 2));
});
