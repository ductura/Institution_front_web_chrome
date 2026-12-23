import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../scripts/forbidden-terms/terms.ts";
import { publicVerificationHr } from "../../../../../src/components/public-verification/messages.hr.ts";
import { messagesHr as appText } from "../../../../../src/lib/i18n/messages.hr.ts";
import { resolve } from "../../routes";
import { mentorWorkloadMessages } from "../institution/mentor-workload/messages.hr";
import { adminGuideHr } from "../institution/guide/messages.hr";
import { facultySettingsMessages } from "../institution/faculty-settings/messages.hr";
import { csvImportMessages, isvuImportMessages, isvuPageMessages } from "../institution/isvu/messages.hr";
import { messagesHr as institutionText, newCourseMessages, courseGroupMessages, institutionHostMessages } from "../institution/messages.hr";
import { thresholdMessages } from "../institution/origin-thresholds/messages.hr";
import { retentionMessages } from "../institution/data-retention/messages.hr";
import { studentDataExportMessages } from "../institution/student-data-export/messages.hr";
import { alatiMessages } from "../lekta/alati/messages.hr";
import { aiDeclarationMessages } from "../teacher/ai-declaration/messages.hr";
import { assignmentFormHr } from "../teacher/assignment-form/messages.hr";
import { assignmentMilestonesMessages } from "../teacher/assignment-milestones/messages.hr";
import { teacherCommentsMessages } from "../teacher/comments/messages.hr";
import { bankPageMessages } from "../teacher/comment-bank-page/messages.hr";
import { teacherGuideHr } from "../teacher/guide/messages.hr";
import { n07Messages } from "../teacher/n07/messages.hr";
import { n13Messages } from "../teacher/n13/messages.hr";
import { publishHr } from "../teacher/publish/messages.hr";
import { submissionsMessages } from "../teacher/submissions/messages.hr";
import { skupnoMessages } from "../teacher/submissions/skupno/messages.hr";
import { objavaMessages } from "../teacher/submissions/objava/messages.hr";
import { reviewMessages } from "../teacher/work/review/messages.hr";
import { pgMessages } from "../teacher/work/review/pg-messages.hr";
import { exportMessages } from "../teacher/work/review/export-messages.hr";
import { bulkText } from "../teacher/submissions/bulk/messages.hr";
import { thesisReportMessages } from "../institution/thesis-overview/report/messages.hr";
import { ADMIN_GUIDE, guideHref, guideLink, guideLinks, quotedLabels, TEACHER_GUIDE, type Guide } from "./guide";

// The catalogues of the pages the guides explain: a label a guide quotes must be one of their texts,
// so the guide names no button or place the interface does not have.
const INTERFACE = JSON.stringify([
  appText, institutionText, institutionHostMessages, newCourseMessages, courseGroupMessages, publicVerificationHr,
  mentorWorkloadMessages, facultySettingsMessages, csvImportMessages, isvuImportMessages, isvuPageMessages,
  thresholdMessages, retentionMessages, studentDataExportMessages, alatiMessages, aiDeclarationMessages,
  assignmentFormHr, assignmentMilestonesMessages, teacherCommentsMessages, bankPageMessages, n07Messages,
  n13Messages, publishHr, submissionsMessages, skupnoMessages, objavaMessages, exportMessages, pgMessages, reviewMessages,
  bulkText, thesisReportMessages,
]);

const GUIDES: readonly { name: string; guide: Guide; role: "teacher" | "admin"; accounts: readonly ("teacher" | "institution_admin")[] }[] = [
  { name: "teacher", guide: teacherGuideHr, role: "teacher", accounts: ["teacher"] },
  { name: "admin", guide: adminGuideHr, role: "admin", accounts: ["institution_admin"] },
];

describe.each(GUIDES)("UPUTE-NASTAVNIK-ADMIN: the $name guide", ({ guide, role, accounts }) => {
  it("has groups and sections with unique ids, each with an intro and steps", () => {
    const groups = guide.groups.map((g) => g.id);
    expect(new Set(groups).size).toBe(groups.length);
    const sections = guide.groups.flatMap((g) => g.sections.map((s) => `${g.id}/${s.id}`));
    expect(new Set(sections).size).toBe(sections.length);
    for (const section of guide.groups.flatMap((g) => g.sections)) {
      expect(section.intro.length, section.id).toBeGreaterThan(0);
      expect(section.steps.length, section.id).toBeGreaterThan(0);
    }
  });

  it("links only to pages its reader may open", () => {
    const links = guideLinks(guide);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(resolve(link.href, role, accounts), link.href).toMatchObject({ kind: "page", page: { path: link.href } });
    }
  });

  it("quotes only labels the interface has", () => {
    const labels = quotedLabels(guide);
    expect(labels.length).toBeGreaterThan(10);
    expect(labels.filter((label) => !INTERFACE.includes(JSON.stringify(label).slice(1, -1)))).toEqual([]);
  });

  it("holds no forbidden term", () => {
    expect(findForbiddenTerms(JSON.stringify(guide), "hr")).toEqual([]);
  });

  it("has a page of its own, for its role only", () => {
    const own = guideHref(role)!;
    expect(resolve(own, role, accounts)).toMatchObject({ kind: "page", page: { path: own, label: guide.title } });
    const other = role === "teacher" ? "student" : "teacher";
    expect(resolve(own, other, [])).not.toMatchObject({ kind: "page" });
  });
});

describe("UPUTE-NASTAVNIK-ADMIN: the rail's foot", () => {
  it("links the teacher's and the administrator's guide, the student's first-visit guide once more, and none without a role", () => {
    const link = (path: string) => `/aplikacija${path}`;
    const names = { teacherGuide: teacherGuideHr.title, adminGuide: adminGuideHr.title, guideAgain: "Ponovi vodič kroz Ducturu" };
    expect(guideLink("teacher", link, names)).toEqual([{ href: `/aplikacija${TEACHER_GUIDE}`, label: "Upute za nastavnika" }, { href: "/aplikacija/nastavnik/moji-kolegiji?vodic=1", label: "Ponovi vodič kroz Ducturu" }]);
    expect(guideLink("admin", link, names)).toEqual([{ href: `/aplikacija${ADMIN_GUIDE}`, label: "Upute za administratora" }, { href: "/aplikacija/ustanova/pregled?vodic=1", label: "Ponovi vodič kroz Ducturu" }]);
    expect(guideLink("student", link, names)).toEqual([{ href: "/aplikacija/student/moji-zadaci?vodic=1", label: "Ponovi vodič kroz Ducturu" }]);
    expect(guideLink(null, link, names)).toEqual([]);
  });

  it("the guides do not speak of AI levels, which the assignment does not have", () => {
    for (const { guide } of GUIDES) expect(JSON.stringify(guide).toLowerCase()).not.toMatch(/razin[aeiu]/u);
  });
});
