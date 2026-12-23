// ARH-G3: teacher and student code do not import each other; what both need lives in src/host/shared.
// Shared code imports neither side: otherwise the border would only be crossed through shared/.
// Teacher code is teacher/ (ARH-G4 folded nastavnik/ into it). Every import form counts (static, type, dynamic, re-export, vi.mock),
// and tests count too: a test that reaches across the border ties the two folders just the same.
// BASELINE lists the imports that were here before the rule. It may only shrink: a new import, or an entry whose
// import is gone, fails, and MOST_ALLOWED keeps a new import from being written in together with its entry.
// To clear an entry, move the shared unit into shared/ with its tests; do not add one.
import { readdirSync, readFileSync } from "node:fs";
import { join, posix, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = import.meta.dirname;
const IMPORT = /(?:\bfrom\s*|\bimport\s*|\b(?:import|require|importActual|importOriginal|mock|doMock|unmock)\s*(?:<[^()]*>)?\(\s*(?:import\(\s*)?)["'`](\.{1,2}\/[^"'`\n]+)["'`]/g;

const sideOf = (path: string): "student" | "teacher" | null =>
  path.startsWith("student/") ? "student" : path.startsWith("teacher/") ? "teacher" : null;

/** Imports of `file` (a path under src/host) that cross the border, without duplicates, sorted. */
export function crossImports(file: string, source: string): string[] {
  const side = sideOf(file);
  if (side === null && !file.startsWith("shared/")) return [];
  const targets = [...source.matchAll(IMPORT)].map((m) => posix.join(posix.dirname(file), m[1]!).replace(/\.tsx?$/, ""));
  return [...new Set(targets.filter((target) => ![null, side].includes(sideOf(target))))].sort();
}

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });

/** How many imports a baseline lists, over all files. */
const listed = (baseline: Readonly<Record<string, readonly string[]>>): number => Object.values(baseline).flat().length;

/** The imports BASELINE may list. Lower it with every cleared import; it never goes up. */
const MOST_ALLOWED = 99;
const BASELINE: Readonly<Record<string, readonly string[]>> = {
  "shared/revision-plan/StudentComparison.tsx": ["teacher/n11/model"],
  "shared/revision-playback/SavedVersions.dom.test.ts": [
    "teacher/slides/SlidesReview",
    "teacher/slides/read",
    "teacher/work/sheet/SheetReview",
    "teacher/work/sheet/read",
  ],
  "shared/revision-playback/SavedVersions.tsx": [
    "teacher/slides/SlidesReview",
    "teacher/slides/read",
    "teacher/work/sheet/SheetReview",
    "teacher/work/sheet/read",
  ],
  "shared/rounds/Rounds.tsx": ["teacher/n11/model"],
  "student/WorkEditorPage.tsx": ["teacher/n09/entry"],
  "student/mentorship-request/MentorshipRequestPage.dom.test.ts": ["teacher/mentorships/StudentSubstitutes"],
  "student/mentorship-request/MentorshipRequestPage.tsx": [
    "teacher/key-dates/KeyDates",
    "teacher/key-dates/contract",
    "teacher/key-dates/messages.hr",
    "teacher/mentorships/StudentSubstitutes",
    "teacher/mentorships/substitution",
  ],
  "student/mentorship-request/model.test.ts": ["teacher/mentorships/model"],
  "student/other/index.tsx": [
    "teacher/n09/StudentReplay",
    "teacher/n09/useReplayEntry",
  ],
  "student/submission/StudentFacts.tsx": [
    "teacher/n06/ProcessTimeline",
    "teacher/n06/StatusBar",
    "teacher/n06/WorkFacts",
  ],
  "student/submission/SubmittedWorkWorkspace.tsx": [
    "teacher/n06/StudioIcons",
    "teacher/n09/entry",
  ],
  "student/submission/receipt/SubmittedReceipt.tsx": ["teacher/n09/entry"],
  "student/submission/revision-review/RevisionReview.tsx": ["teacher/n11/model"],
  "student/submission/submitted-text-v5.test.ts": ["teacher/submissions/model"],
  "student/submission/summary/BeforeSubmitStep.tsx": ["teacher/n09/entry"],
  "student/work/origin/OriginBody.tsx": [
    "teacher/paragraph-origin/ParagraphOrigin",
    "teacher/provenance/AssistantMatchSection",
    "teacher/provenance/contract",
    "teacher/provenance/origin",
    "teacher/provenance/text-read",
    "teacher/report-exclusions/ReportExclusions",
    "teacher/report-exclusions/port",
  ],
  "student/work/origin/OriginPage.tsx": [
    "teacher/provenance/contract",
    "teacher/provenance/origin",
    "teacher/provenance/origin-messages.hr",
  ],
  "student/work/origin/OriginView.tsx": [
    "teacher/provenance/origin",
    "teacher/provenance/origin-messages.hr",
    "teacher/provenance/origin-model",
  ],
  "student/work/origin/model.ts": ["teacher/provenance/origin"],
  "student/work/origin/origin-match.dom.test.ts": [
    "teacher/provenance/fake-match",
    "teacher/provenance/match-model",
    "teacher/provenance/origin",
    "teacher/provenance/origin-messages.hr",
    "teacher/report-exclusions/fake",
  ],
  "student/work/origin/origin.test.tsx": [
    "teacher/provenance/origin-messages.hr",
    "teacher/provenance/origin-model",
  ],
  "student/work/origin/paragraph-origin.dom.test.ts": [
    "teacher/paragraph-origin/ParagraphOrigin",
    "teacher/paragraph-origin/messages.hr",
    "teacher/provenance/fake-match",
    "teacher/provenance/marked-text",
    "teacher/provenance/origin",
    "teacher/provenance/text-read",
  ],
  "student/work/origin/read.ts": ["teacher/provenance/origin"],
  "teacher/assignment-card/AssignmentCards.tsx": [
    "student/home/desk",
    "student/home/format",
    "student/home/messages.hr",
  ],
  "teacher/assignment-card/TeacherDashboard.tsx": ["student/home/format"],
  "teacher/assignment-facts/AssignmentFacts.tsx": ["student/home/TasksDesk.module.css"],
  "teacher/first-visit/FirstVisit.dom.test.ts": ["student/home/stored"],
  "teacher/first-visit/FirstVisit.tsx": ["student/home/stored"],
  "teacher/mentorships/mentorship-texts.test.ts": ["student/mentorship-request/messages.hr"],
  "teacher/merlin/Merlin.tsx": ["student/home/taskCard"],
  "teacher/n04/announcements/CourseAnnouncements.dom.test.ts": [
    "student/courses/AnnouncementList",
    "student/courses/announcements",
  ],
  "teacher/n04/announcements/CourseAnnouncements.tsx": [
    "student/courses/AnnouncementList",
    "student/courses/announcements",
  ],
  "teacher/n04/announcements/messages.hr.ts": ["student/courses/announcements"],
  "teacher/n04/announcements/model.ts": ["student/courses/announcements"],
  "teacher/n06/LiveShell.tsx": ["student/work/StudentWorkFrame"],
  "teacher/n06/StudioWorkspace.tsx": ["student/portfolio/PortfolioReflections"],
  "teacher/n10/SummaryPage.tsx": ["student/home/taskCard"],
  "teacher/n12/N12Consultations.tsx": ["student/home/format"],
  "teacher/n13/Extensions.tsx": ["student/home/format"],
  "teacher/n16/WorksList.tsx": ["student/home/desk"],
  "teacher/provenance/composition-read.ts": ["student/work/origin/model"],
  "teacher/questionnaire/Questionnaires.tsx": [
    "student/home/TasksDesk.module.css",
    "student/home/desk",
    "student/home/taskCard",
  ],
  "teacher/review/event-log/event-log.dom.test.ts": [
    "student/evidence/log-crypto",
    "student/evidence/log.fixture",
  ],
  "teacher/review/event-log/model.test.ts": [
    "student/evidence/log-crypto",
    "student/evidence/log.fixture",
  ],
  "teacher/review/event-log/model.ts": ["student/evidence/log-crypto"],
  "teacher/review/event-log/read.ts": ["student/evidence/log-crypto"],
  "teacher/shell/TeachingDesk.tsx": ["student/home/format"],
  "teacher/submissions/history/SubmissionHistory.tsx": ["student/home/taskCard"],
  "teacher/teaching-team/TeachingTeam.tsx": ["student/home/TasksDesk.module.css"],
  "teacher/work-team/TeamsPage.dom.test.ts": ["student/work-team/messages.hr"],
  "teacher/work-team/TeamsPanel.tsx": [
    "student/work-team/ContributionCard",
    "student/work-team/model",
  ],
  "teacher/work-team/contribution.ts": ["student/work-team/read"],
  "teacher/work-team/model.ts": ["student/work-team/model"],
  "teacher/work-team/read.ts": ["student/work-team/read"],
  "teacher/work/review/pg-model.test.ts": ["student/work/origin/model"],
  "teacher/work/review/pg.dom.test.ts": ["student/work/origin/model"],
};

describe("teacher and student do not import each other, and shared imports neither (ARH-G3)", () => {
  const files = sourceFiles(ROOT).map((path) => relative(ROOT, path).split("\\").join("/"));
  const found = Object.fromEntries(
    files
      .map((file) => [file, crossImports(file, readFileSync(join(ROOT, file), "utf8"))] as const)
      .filter(([, targets]) => targets.length > 0),
  );

  it("reads both sides and shared", () => {
    expect(files.filter((file) => file.startsWith("shared/")).length).toBeGreaterThan(50);
    expect(files.filter((file) => sideOf(file) === "teacher").length).toBeGreaterThan(100);
    expect(files.filter((file) => sideOf(file) === "student").length).toBeGreaterThan(100);
  });

  it("has one teacher folder, so no teacher code escapes the rule under the old name", () => {
    expect(files.filter((file) => file.startsWith("nastavnik/"))).toEqual([]);
  });

  it("finds no import beyond the baseline, and the baseline holds no stale entry", () => {
    expect(found).toEqual(BASELINE);
  });

  it("only shrinks: the baseline lists exactly the allowed number of imports", () => {
    expect(listed(BASELINE)).toBe(MOST_ALLOWED);
  });

  it("counts a new file and a new import under a listed file as one more", () => {
    const [file, targets] = Object.entries(BASELINE)[0]!;
    expect(listed({ ...BASELINE, "teacher/new/a.ts": ["student/home/desk"] })).toBe(MOST_ALLOWED + 1);
    expect(listed({ ...BASELINE, [file]: [...targets, "student/home/desk"] })).toBe(MOST_ALLOWED + 1);
  });

  it("catches every import form, in both directions", () => {
    const forms = [
      'import { a } from "../../student/home/desk";',
      'import {\n  a,\n} from "../../student/home/desk";',
      'import type { A } from "../../student/home/desk.ts";',
      'import "../../student/home/desk";',
      'export { a } from "../../student/home/desk";',
      'const page = lazy(() => import("../../student/home/desk"));',
      'type A = import("../../student/home/desk").A;',
      'vi.mock("../../student/home/desk", () => ({}));',
      'vi.mock(import("../../student/home/desk"), () => ({}));',
      'await vi.importActual<typeof import("../../student/home/desk")>("../../student/home/desk");',
    ];
    for (const form of forms) {
      expect({ form, hit: crossImports("teacher/n16/a.ts", form) }).toEqual({ form, hit: ["student/home/desk"] });
      expect({ form, hit: crossImports("teacher/kolegiji/a.ts", form) }).toEqual({ form, hit: ["student/home/desk"] });
    }
    expect(crossImports("student/work/a.ts", 'import { a } from "../../teacher/n09/entry";')).toEqual(["teacher/n09/entry"]);
    expect(crossImports("student/work/a.ts", 'import { a } from "../../teacher/kolegiji/model";')).toEqual(["teacher/kolegiji/model"]);
  });

  it("catches shared code that imports a side", () => {
    expect(crossImports("shared/a/b.ts", 'import { a } from "../../teacher/n11/model";')).toEqual(["teacher/n11/model"]);
    expect(crossImports("shared/a/b.ts", 'import { a } from "../../teacher/kolegiji/model";')).toEqual(["teacher/kolegiji/model"]);
    expect(crossImports("shared/a/b.ts", 'import { a } from "../../student/home/desk";')).toEqual(["student/home/desk"]);
    expect(crossImports("shared/a/b.ts", 'import { a } from "../enrol-code";')).toEqual([]);
  });

  it("leaves imports of shared code, the own side and files outside both alone", () => {
    expect(crossImports("teacher/n16/a.ts", 'import { a } from "../../shared/enrol-code";')).toEqual([]);
    expect(crossImports("teacher/n16/a.ts", 'import { a } from "../n09/entry";')).toEqual([]);
    expect(crossImports("teacher/kolegiji/a.ts", 'import { a } from "../n04/model";')).toEqual([]);
    expect(crossImports("pages.tsx", 'import { a } from "./student/home/desk";')).toEqual([]);
  });
});
