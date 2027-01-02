import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import { submitForReplay } from './priprema-predaje';
import { app, demoTeacherHome, webOrigin } from './stog';
import { describePageOnFailure, dismissGuide, expectDemoSession, signInThroughPreloader, signInUnenrolledStudent } from './student';
import { createFreshAssignment, enrolFirstCourseAndStartWork, postFromPage as post } from './svjez-zadatak';

describePageOnFailure();

// PM2-R10 (F4, A4): the whole K-4 flow in one test, on invented data only: the teacher creates a
// course, an assignment and an enrolment code, a student enrols with that code and writes, and
// the student and the teacher then read the very same process summary. It does not depend on the
// seed work of INT-02..INT-04, so it can run alone: `pnpm test:sistem k4-puni-tok`.

test('PM2-R10: nastavnik stvara zadatak i kod, student se upisuje i piše, oba vide isti sažetak procesa', async ({ browser }) => {
  const runId = randomUUID();
  const courseName = `Ogledni kolegij K-4 ${runId.slice(0, 8)}`;
  const assignmentTitle = `Ogledni zadatak K-4 ${runId.slice(0, 8)}`;
  const paragraph = `U oglednom vrtu mjerimo vlagu tla (${runId}).`;
  const teacherContext = await browser.newContext({ baseURL: webOrigin });
  const studentContext = await browser.newContext({ baseURL: webOrigin });

  try {
    const teacher = await teacherContext.newPage();
    const student = await studentContext.newPage();

    const { assignmentId, code } = await test.step('Nastavnik stvara kolegij, zadatak i kod za upis', async () => {
      await signInThroughPreloader(teacher, 'demo-teacher');
      await expect(teacher).toHaveURL(`${webOrigin}${demoTeacherHome}`);
      await expectDemoSession(teacher, 'teacher');

      const { assignmentId, code } = await createFreshAssignment(teacher, { courseName, title: assignmentTitle });

      await teacher.reload();
      // N-01 keeps the course groups under 'Upravljanje kolegijima'.
      await teacher.getByText('Upravljanje kolegijima', { exact: true }).click();
      const group = teacher.getByRole('main').getByRole('button').filter({ hasText: courseName });
      await expect(group).toHaveAttribute('aria-expanded', 'false');
      await group.click();
      await expect(teacher.getByRole('heading', { name: courseName, exact: true })).toBeVisible();
      return { assignmentId, code };
    });

    await test.step('Neupisani student upisuje se kodom na prvom ekranu nakon prijave, potvrđuje obavijest i započinje rad', async () => {
      await signInUnenrolledStudent(student);
      await enrolFirstCourseAndStartWork(student, code, assignmentId);
    });

    const { documentId, revision } = await test.step('Student piše odlomak, a poslužitelj potvrđuje snimku', async () => {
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
      const { revision } = await commit.json();
      expect(revision).toBeGreaterThan(0);
      return { documentId: commit.request().postDataJSON().documentId as string, revision: revision as number };
    });

    await test.step('Nacrt je privatan do potvrde predaje', async () => {
      const draft = await post(teacher, '/api/v1/process-summary', { documentId });
      expect(draft.status).toBe(404);
      await submitForReplay(student, documentId, revision);
    });

    await test.step('Student i nastavnik čitaju isti sažetak procesa', async () => {
      const own = await post(student, '/api/v1/process-summary', { documentId });
      expect(own.status, 'Sažetak za studenta').toBe(200);
      expect(own.body).toMatchObject({ summaryFormat: 'ductus-process-summary-v1' });
      const teachers = await post(teacher, '/api/v1/process-summary', { documentId });
      expect(teachers.status, 'Sažetak za nastavnika kolegija').toBe(200);
      expect(teachers.body).toEqual(own.body);
    });
  } finally {
    await Promise.all([teacherContext.close(), studentContext.close()]);
  }
});
