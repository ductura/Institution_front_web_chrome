// ARH-G2: page code reaches the generated client (createApi) through its own types. A double cast over it
// (`createApi(...) as unknown as XCall`) throws that typing away, so a new one fails here. The scan walks every
// subfolder of src/host; tests are left out (a test stub may widen on purpose, see shared/api-call-stub.ts).
// BASELINE lists the sites still to convert. It may only shrink: a new file, a higher count or a stale entry fails.
// Editor and submission pages are on it for now because another session works on them.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = import.meta.dirname;
const CAST_OVER_CREATE_API = /\bcreateApi\b[^;\n]*(?:\n[^;\n]*){0,2}?\bas unknown as\b/g;

export const countCasts = (source: string): number => source.match(CAST_OVER_CREATE_API)?.length ?? 0;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });

const BASELINE: Readonly<Record<string, number>> = {
  "ProblemReportHelp.tsx": 1,
  "editor/assistant-chat/declaration-attach.ts": 1,
  "editor/bibliography/import/LiteratureIo.tsx": 1,
  "editor/citation-styles/use-institution-style.ts": 1,
  "editor/left/FacultyExamTerms.tsx": 1,
  "editor/left/LeftSectionsHost.tsx": 1,
  "editor/proof-requests/proof-requests.ts": 1,
  "editor/proof-requests/recommended-sources.ts": 1,
  "editor/right/MentorCompare.tsx": 1,
  "editor/sources-mention/required-literature.ts": 1,
  "editor/work/review/ReviewHost.tsx": 1,
  "editor/work-history/WorkHistoryHost.tsx": 1,
  "institution/usage-metrics/UsageMetricsPage.tsx": 1,
  "nastavnik/kolegiji/CourseCodesRoot.tsx": 1,
  "pages.tsx": 1,
  "shell/notifications/ShellNotifications.tsx": 2,
  "shell/search/StudentSearch.tsx": 2,
  "student/courses/CoursePage.tsx": 2,
  "student/courses/CoursesPages.tsx": 2,
  "student/courses/WorksPage.tsx": 1,
  "student/courses/announcements.ts": 1,
  "student/courses/syllabus/port.ts": 1,
  "student/courses/weekly-plan/port.ts": 1,
  "student/deadlines-calendar/DeadlinesCalendarPage.tsx": 1,
  "student/feedback-history/FeedbackHistoryPage.tsx": 1,
  "student/home/HomePage.tsx": 2,
  "student/home/WeekPage.tsx": 2,
  "student/home/next-read.ts": 1,
  "student/mentorship-request/MentorshipRequestPage.tsx": 3,
  "student/portfolio/port.ts": 1,
  "student/submission/declaration/step-ports.ts": 1,
  "student/submission/history/AfterSubmission.tsx": 1,
  "student/submission/revision/RevisionNotice.tsx": 1,
  "student/submission/withdraw/WithdrawSubmission.tsx": 1,
  "student/submission-package/SubmissionPackage.tsx": 1,
  "student/work/frame.tsx": 1,
  "student/works-dialog/WorksDialog.tsx": 1,
  "teacher/assignment-facts/InterruptedPublish.tsx": 1,
  "teacher/mentorships/MentorshipsPage.tsx": 7,
  "teacher/mentorships/agreed-tasks.ts": 1,
  "teacher/mentorships/plan-actions.ts": 1,
  "teacher/merlin/MerlinPage.tsx": 1,
  "teacher/n04/CourseStudentsPage.tsx": 1,
  "teacher/n05/FastPathPage.tsx": 1,
  "teacher/n07/ReceiptPage.tsx": 2,
  "teacher/overview.tsx": 1,
};

describe("no double cast over createApi (ARH-G2)", () => {
  const found = Object.fromEntries(
    sourceFiles(ROOT)
      .map((path) => [relative(ROOT, path).split("\\").join("/"), countCasts(readFileSync(path, "utf8"))] as const)
      .filter(([, count]) => count > 0),
  );

  it("reads subfolders", () => {
    expect(sourceFiles(ROOT).some((path) => relative(ROOT, path).split(/[\\/]/).length > 3)).toBe(true);
  });

  it("finds no site beyond the baseline, and the baseline holds no stale entry", () => {
    expect(found).toEqual(BASELINE);
  });

  it("keeps the converted admin and threshold pages off the baseline", () => {
    const converted = Object.keys(BASELINE).filter((path) => /^(admin|institution\/origin-thresholds)\//.test(path));
    expect(converted).toEqual([]);
  });

  it("catches the one-line and the wrapped form", () => {
    expect(countCasts("const call = createApi() as unknown as XCall;")).toBe(1);
    expect(countCasts("const call = ((...args: unknown[]) => createApi()(...args)) as unknown as XCall;")).toBe(1);
    expect(countCasts("const call = createApi({\n  baseUrl,\n}) as unknown as XCall;")).toBe(1);
    expect(countCasts("const call: XCall = createApi();")).toBe(0);
  });
});
