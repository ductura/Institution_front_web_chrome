// ARH-G2: page code reaches the generated client (createApi) through its own types. A double cast over it
// (`createApi(...) as unknown as XCall`) throws that typing away, so a new one fails here. The scan walks every
// subfolder of src/host; tests are left out (a test stub may widen on purpose, see shared/api-call-stub.ts).
// The same holds one step later, over a client passed in as an argument (`call as unknown as XCall`).
// REMAINING lists the sites still to convert, grouped by why they are still there. It may only shrink: a new file,
// a higher count or a stale entry fails, and MOST_ALLOWED keeps a new entry from being written in.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = import.meta.dirname;
const CLIENT_BEFORE = /\bcreateApi\b[^;\n]*(?:\n[^;\n]*){0,2}$/;
const CALL_AFTER = /^\s+[\w.]*Call\b/;

/** Double casts over createApi() (up to two lines above) or to a call type (`…Call`). */
export const countCasts = (source: string): number =>
  [...source.matchAll(/\bas unknown as\b/g)].filter(({ index, 0: cast }) =>
    CLIENT_BEFORE.test(source.slice(Math.max(0, index - 1000), index)) || CALL_AFTER.test(source.slice(index + cast.length))).length;

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name) ? [path] : [];
  });

const REMAINING: readonly { readonly why: string; readonly sites: Readonly<Record<string, number>> }[] = [
  {
    why: "Lab-editor owns the editor pages",
    sites: {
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
    },
  },
  {
    why: "open PRs #2811, #2785, #2776 and #2515 change the file",
    sites: {
      "shell/notifications/ShellNotifications.tsx": 2,
    },
  },
  {
    why: "open PRs #2811 and #2788 change the file",
    sites: {
      "teacher/overview.tsx": 4,
    },
  },
  {
    why: "open PR #2469 changes the file",
    sites: {
      "teacher/n07/ReceiptPage.tsx": 2,
    },
  },
  {
    why: "the student pages are converted in their own open PR, #2798",
    sites: {
      "student/courses/CoursePage.tsx": 2,
      "student/courses/CoursesPages.tsx": 2,
      "student/courses/WorksPage.tsx": 1,
      "student/courses/announcements.ts": 1,
      "student/courses/syllabus/port.ts": 1,
      "student/courses/weekly-plan/port.ts": 1,
      "student/deadlines-calendar/DeadlinesCalendarPage.tsx": 1,
      "student/feedback-history/FeedbackHistoryPage.tsx": 2,
      "student/home/HomePage.tsx": 2,
      "student/home/WeekPage.tsx": 2,
      "student/home/next-read.ts": 1,
      "student/mentorship-request/MentorshipRequestPage.tsx": 3,
      "student/portfolio/port.ts": 1,
      "student/work/WorkIndex.tsx": 2,
      "student/work/frame.tsx": 1,
      "student/works-dialog/WorksDialog.tsx": 1,
    },
  },
  {
    why: "the submission pages belong to open PRs #2810, #2811 and #2798",
    sites: {
      "student/submission/declaration/attached-count.ts": 1,
      "student/submission/declaration/step-ports.ts": 3,
      "student/submission/history/AfterSubmission.tsx": 1,
      "student/submission/revision/RevisionNotice.tsx": 1,
      "student/submission/withdraw/WithdrawSubmission.tsx": 1,
      "student/submission-package/SubmissionPackage.tsx": 1,
    },
  },
];
/** The sum over REMAINING. Lower it with every converted site; it never goes up. */
const MOST_ALLOWED = 51;
const BASELINE: Readonly<Record<string, number>> = Object.assign({}, ...REMAINING.map((group) => group.sites));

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

  it("only shrinks: the sites left add up to the allowed number, each file once", () => {
    const counts = REMAINING.flatMap((group) => Object.values(group.sites));
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(MOST_ALLOWED);
    expect(counts).toHaveLength(Object.keys(BASELINE).length);
  });

  it("keeps the converted admin and threshold pages off the baseline", () => {
    const converted = Object.keys(BASELINE).filter((path) => /^(admin|institution\/origin-thresholds)\//.test(path));
    expect(converted).toEqual([]);
  });

  it("catches the cast over a client passed in, and leaves other casts alone", () => {
    expect(countCasts("readSecond(call as unknown as SecondCall, id)")).toBe(1);
    expect(countCasts("a(createApi() as unknown as ACall),\nb(createApi() as unknown as BCall),")).toBe(2);
    expect(countCasts("const view = body as unknown as Overview;")).toBe(0);
  });

  it("catches the one-line and the wrapped form", () => {
    expect(countCasts("const call = createApi() as unknown as XCall;")).toBe(1);
    expect(countCasts("const call = ((...args: unknown[]) => createApi()(...args)) as unknown as XCall;")).toBe(1);
    expect(countCasts("const call = createApi({\n  baseUrl,\n}) as unknown as XCall;")).toBe(1);
    expect(countCasts("const call: XCall = createApi();")).toBe(0);
  });
});
