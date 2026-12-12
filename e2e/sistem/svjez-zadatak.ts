import { randomUUID } from 'node:crypto';

import { expect, type Page } from '@playwright/test';

import { app, webOrigin } from './stog';

/**
 * A course, an assignment and an enrolment code of one run (SKP-5): a test that changes a work for
 * good (INT-03 submits it) works on its own assignment, so the seed's shared demo work stays open
 * for VS-1, INT-13, INT-20 and the headings test, in any order and on a database that was not reseeded.
 */

/** A POST from the page, with its session cookie, as the shipped app sends it. */
export function postFromPage(page: Page, path: string, data: object) {
  return page.evaluate(async ({ path, data }) => {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    });
    return { status: response.status, body: await response.json().catch(() => null) };
  }, { path, data });
}

export type FreshAssignmentInput = {
  courseName: string;
  title: string;
  /** Defaults: the K-4 short paper without a declaration. */
  workType?: string;
  aiPolicy?: 'prohibited' | 'partially_allowed' | 'allowed';
  aiPurposes?: string[];
};

/** The signed-in teacher (`teacher`) creates the course, the assignment and a code for enrolment. */
export async function createFreshAssignment(teacher: Page, input: FreshAssignmentInput) {
  const course = await postFromPage(teacher, '/api/v1/institution/courses', {
    name: input.courseName, academicYear: '2026/2027', aiPolicy: 'partially_allowed',
  });
  expect(course.status, 'Izrada kolegija').toBe(200);
  const courseId = course.body.id as string;

  const now = Date.now();
  const assignment = await postFromPage(teacher, `/api/v1/institution/courses/${courseId}/assignments`, {
    requestKey: randomUUID(), title: input.title, instructions: 'Izmišljeni opis zadatka.',
    workType: input.workType ?? 'short_paper',
    opensAt: new Date(now - 3_600_000).toISOString(),
    dueAt: new Date(now + 30 * 86_400_000).toISOString(),
    aiPolicy: input.aiPolicy ?? 'prohibited', aiPurposes: input.aiPurposes ?? [], evidenceProfile: 'basic',
    importAllowed: false, wordMin: null, wordMax: null,
  });
  expect(assignment.status, 'Izrada zadatka').toBe(201);

  const issued = await postFromPage(teacher, `/api/v1/institution/courses/${courseId}/enrollment-code`, {
    validUntil: new Date(now + 7 * 86_400_000).toISOString(),
  });
  expect(issued.status, 'Izdavanje koda za upis').toBe(200);
  expect(issued.body.code).toMatch(/^[0-9A-F]{4}(?:-[0-9A-F]{4}){3}$/);
  return { courseId, assignmentId: assignment.body.id as string, code: issued.body.code as string };
}

/**
 * The signed-in student enrols with `code` on "Upis", acknowledges the assignment's notice and starts
 * the work; returns its path (/aplikacija/student/radni-prostor/<id>) once the editor can be written in.
 */
export async function enrolAndStartWork(student: Page, code: string, assignmentId: string) {
  await student.goto(app('/student/upis-u-kolegij'));
  await student.getByLabel('Kod kolegija').fill(code);
  await student.getByRole('button', { name: 'Upiši', exact: true }).click();
  // The enrolment leads to the assignment's notice (/zadatak/<id>); the editor opens only after
  // the student acknowledges what is recorded.
  await expect(student).toHaveURL(`${webOrigin}${app(`/student/zadatak/${assignmentId}`)}`, { timeout: 30_000 });
  await student.getByRole('checkbox', { name: /Pročitao\/la sam obavijest/ }).check();
  await student.getByRole('button', { name: 'Potvrdi i otvori editor', exact: true }).click();
  // After the acknowledgment the app goes on to the editor by itself; the "Otvori editor" link
  // is only there when it stays on the notice, so it is used only if it is shown.
  await student.getByRole('link', { name: 'Otvori editor', exact: true }).click({ timeout: 3_000 }).catch(() => undefined);
  const workPath = app(`/student/radni-prostor/${assignmentId}`);
  await expect(student).toHaveURL(`${webOrigin}${workPath}`, { timeout: 30_000 });
  // A new assignment has no work yet: "Započni rad" on its page makes it (one work per student
  // and assignment) and only the server's answer opens the editor.
  await student.getByRole('button', { name: /^Započni rad/ }).click();
  await expect(student.getByRole('textbox', { name: 'Tekst rada', exact: true })).toBeEditable({ timeout: 30_000 });
  return workPath;
}

/**
 * INT-03's own course: its name starts with this prefix and goes on with the run's time, so the
 * newest one sorts last and INT-04 finds the submission of the latest INT-03 on the same database.
 */
export const INT03_COURSE_PREFIX = 'Izmišljeni seminar INT-03 ';
export const int03Names = (startedAt: Date, runId: string) => {
  const stamp = `${startedAt.toISOString()} ${runId.slice(0, 8)}`;
  return { courseName: `${INT03_COURSE_PREFIX}${stamp}`, title: `Izmišljeni seminarski rad INT-03 ${stamp}` };
};
