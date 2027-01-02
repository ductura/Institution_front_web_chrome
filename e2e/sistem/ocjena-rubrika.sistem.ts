import { randomUUID } from 'node:crypto';

import { expect, type Page, test } from '@playwright/test';

import { app, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork } from './svjez-zadatak';

describePageOnFailure();

// ED-NOV-14: grading by rubric from the first word to the published grade, on invented data only.
// The teacher creates an assignment with a rubric, the student writes and submits, the teacher marks
// and publishes, and the student reads the level, the explanation and the grade. It does not depend
// on seed data, so it can run alone: `pnpm test:sistem ocjena-rubrika`.

const criterion = {
  id: 'argument',
  title: 'Argumentacija',
  levels: [
    { label: 'Slabo', descriptor: 'Tvrdnje nisu potkrijepljene.' },
    { label: 'Dobro', descriptor: 'Većina tvrdnji ima potporu.' },
    { label: 'Izvrsno', descriptor: 'Svaka tvrdnja ima potporu.' },
  ],
};

async function putRubric(page: Page, assignmentId: string) {
  return page.evaluate(async ({ path, data }) => {
    const response = await fetch(path, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
    return response.status;
  }, { path: `/api/v1/teacher/assignments/${assignmentId}/rubric`, data: { expectedVersion: 0, criteria: [criterion] } });
}

test('ED-NOV-14: nastavnik ocjenjuje po rubrici i objavljuje, a student vidi razinu, obrazloženje i ocjenu', async ({ browser }) => {
  test.setTimeout(180_000);
  const runId = randomUUID();
  const courseName = `Ogledni kolegij rubrika ${runId.slice(0, 8)}`;
  const title = `Ogledni zadatak rubrika ${runId.slice(0, 8)}`;
  const paragraph = `Ogledni vrt treba zalijevati ujutro (${runId}).`;
  const explanation = `Tvrdnja o zalijevanju ima jasnu potporu (${runId.slice(0, 8)}).`;
  const teacherContext = await browser.newContext({ baseURL: webOrigin });
  const studentContext = await browser.newContext({ baseURL: webOrigin });

  try {
    const teacher = await teacherContext.newPage();
    const student = await studentContext.newPage();

    const { assignmentId, code } = await test.step('Nastavnik stvara zadatak s rubrikom', async () => {
      await signInThroughPreloader(teacher, 'demo-teacher');
      const created = await createFreshAssignment(teacher, { courseName, title });
      expect(await putRubric(teacher, created.assignmentId), 'Spremanje rubrike').toBe(200);
      return created;
    });

    const { documentId, workPath } = await test.step('Student se upisuje i piše', async () => {
      await signInUnenrolledStudent(student);
      await enrolFirstCourseAndStartWork(student, code, assignmentId);
      const path = new URL(student.url()).pathname;
      const editor = student.getByRole('textbox', { name: 'Tekst rada', exact: true });
      await dismissGuide(student);
      await editor.click();
      const [commit] = await Promise.all([
        student.waitForResponse((response) => {
          if (response.url() !== `${webOrigin}/api/v1/evidence/commit` || response.request().method() !== 'POST'
            || [202, 426].includes(response.status())) return false;
          const document = response.request().postDataJSON()?.document;
          return typeof document === 'string' && Buffer.from(document, 'base64').toString('utf8').includes(paragraph);
        }, { timeout: 30_000 }),
        student.keyboard.insertText(paragraph),
      ]);
      expect(commit.status(), 'Spremanje odlomka').toBe(200);
      await expect(student.locator('footer[aria-label="Stanje rada"]').locator('[data-tone]').first())
        .toHaveText('Spremljeno na poslužitelju', { timeout: 30_000 });
      return { documentId: commit.request().postDataJSON().documentId as string, workPath: path };
    });

    await test.step('Student predaje rad', async () => {
      await dismissGuide(student);
      await student.getByRole('banner', { name: 'Zadatak i prikaz' }).getByRole('link', { name: /^Predaj rad/ }).click();
      const submitting = student.getByRole('dialog', { name: 'Predaj rad', exact: true });
      await submitting.getByRole('button', { name: 'Spremi izjavu' }).click();
      await expect(submitting.getByText('Izjava o pomoći je spremljena na poslužitelju.')).toBeVisible();
      const confirmed = submitting.getByRole('checkbox', { name: 'Potvrđujem izjavu', exact: true });
      await expect(confirmed).toBeEnabled();
      await confirmed.click();
      await expect(confirmed).toBeChecked();
      await submitting.getByRole('button', { name: 'Potvrdi predaju' }).click();
      const [submitted] = await Promise.all([
        student.waitForResponse((response) => response.url() === `${webOrigin}/api/v1/submission/v4`
          && response.request().method() === 'POST', { timeout: 30_000 }),
        student.getByRole('dialog', { name: 'Predati rad?' }).getByRole('button', { name: 'Predaj rad', exact: true }).click(),
      ]);
      expect(submitted.status(), 'Predaja').toBe(200);
      await expect(student.getByRole('heading', { name: /^Predano /, level: 1 })).toBeVisible();
    });

    await test.step('Nastavnik označava razinu, objavljuje obrazloženje i ocjenu', async () => {
      await teacher.goto(app(`/nastavnik/rad/${documentId}`));
      await dismissGuide(teacher);
      await teacher.getByRole('tablist', { name: 'Pregled rada' }).getByRole('tab', { name: 'Alati' }).click();
      await teacher.getByText('Ocjena, rubrika, banka komentara, međurokovi i prijedlozi', { exact: true }).click();

      const marks = teacher.getByRole('region', { name: 'Kriteriji ocjenjivanja' });
      await marks.getByRole('radio', { name: /^Izvrsno/ }).check();
      await marks.getByRole('button', { name: 'Spremi', exact: true }).click();
      await expect(marks.getByText('Spremljeno na poslužitelju.')).toBeVisible();

      const publication = teacher.getByRole('region', { name: 'Objava studentu' });
      await publication.getByRole('checkbox', { name: `${criterion.title}: Izvrsno` }).check();
      await publication.getByRole('textbox', { name: 'Obrazloženje za studenta', exact: true }).fill(explanation);
      await publication.getByRole('button', { name: 'Objavi', exact: true }).click();
      await teacher.getByRole('button', { name: 'Objavi studentu', exact: true }).click();
      await expect(publication.getByTestId('objava-stanje')).toContainText('Objavljeno');

      const grade = teacher.getByRole('region', { name: 'Radna ocjena' });
      await grade.getByRole('radio', { name: '5 (izvrstan)' }).check();
      await grade.getByRole('checkbox', { name: 'Objavi studentu' }).check();
      await grade.getByRole('button', { name: 'Spremi ocjenu' }).click();
      await expect(grade.getByText('Ocjena je spremljena na poslužitelju.')).toBeVisible();
    });

    await test.step('Student vidi razinu, obrazloženje i ocjenu', async () => {
      await student.goto(workPath);
    const review = student.getByRole('complementary', { name: 'Pregled predanog rada' });
    await expect(review).toContainText('Radna ocjena: 5 (izvrstan)');
    await student.getByRole('button', { name: 'Pročitaj obrazloženje' }).click();
    const published = student.getByRole('dialog', { name: 'Ocjena je objavljena' });
    await expect(published.locator('[data-appearance-element="published-grade"]')).toContainText('5 (izvrstan)');
    const assessment = published.getByRole('region', { name: 'Procjena nastavnika' });
      await expect(assessment).toContainText(explanation);
      await expect(assessment).toContainText('Izvrsno');
    });
  } finally {
    await Promise.all([teacherContext.close(), studentContext.close()]);
  }
});
