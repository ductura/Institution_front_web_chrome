// Routes of the institution front (#2028 c.6993786629 §1, §3.3): the base the
// app is served under, the page of a path for the signed-in role, and which
// links the app opens itself. Pure functions; src/host/Host.tsx does the effects.
import { HOW_IT_WORKS_HREF, homeHref, navFor, type NavBar, type ShellRole } from "../../../src/components/shell/nav.ts";
import { messagesHr as t } from "../../../locales/hr.ts";
import { consultationMessages } from "../../../src/components/teacher/consultation-records/messages.hr.ts";
import { coverageMessages } from "./host/lekta/coverage/messages.hr.ts";
import { teacherImportMessages } from "./host/institution/isvu/teacher-import/messages.hr.ts";
import { mentorWorkloadMessages } from "./host/institution/mentor-workload/messages.hr.ts";
import { thesisReportMessages } from "./host/institution/thesis-overview/report/messages.hr.ts";
import { izvjestajMessages } from "./host/lekta/izvjestaj/messages.hr.ts";
import { izvoriMessages } from "./host/lekta/izvori/messages.hr.ts";
import { popravakMessages } from "./host/lekta/popravak/messages.hr.ts";
import { povijestMessages } from "./host/lekta/povijest/messages.hr.ts";
import { n11Messages } from "./host/teacher/n11/messages.hr.ts";
import { interviewMessages } from "./host/teacher/interview/messages.hr.ts";
import { n10Messages } from "./host/teacher/n10/messages.hr.ts";
import { messagesHr as workText } from "../../../src/lib/i18n/messages.hr.ts";

import type { AccountKind } from "../../../src/client/api.ts";

import { BASE, type Base } from "./bases";
import { studentDataExportMessages } from "./host/institution/student-data-export/messages.hr";
import { studentDataDownloadMessages } from "./host/public/student-data-download/messages.hr";
import { archiveText } from "./host/student/portfolio/archive-messages.hr";
import { publicVerificationHr } from "../../../src/components/public-verification/messages.hr.ts";
import { VERIFY_PATH } from "./host/public/verify/model";
import { courseStudentsMessages } from "./host/teacher/n04/messages.hr";
import { COURSE_CODES_PATH } from "./host/teacher/kolegiji/model";
import { courseCodesMessages } from "./host/teacher/kolegiji/messages.hr";
import { bankPageMessages } from "./host/teacher/comment-bank-page/messages.hr";
import { groupOverviewMessages } from "./host/teacher/group-overview/messages.hr";
import { courseAggregateMessages } from "./host/teacher/course-aggregate/messages.hr";
import { courseCopyMessages } from "./host/teacher/course-copy/messages.hr";
import { courseRulesMessages } from "./host/teacher/course-rules/messages.hr";
import { questionnaireExportText } from "./host/teacher/questionnaire-export/messages.hr";
import { merlinMessages } from "./host/teacher/merlin/messages.hr";
import { submissionsMessages } from "./host/teacher/submissions/messages.hr";
import { accessDeniedHr, pageLabelsHr, profileHr } from "./i18n/messages.hr";
import { originText } from "./host/shared/provenance/origin-messages.hr";
import { commentReplyText } from "./host/student/comment-reply/messages.hr";
import { interviewMessages as studentInterviewText } from "./host/student/interview/messages.hr";
import { similarityMessages } from "./host/shared/similarity/messages.hr";
import { feedbackHistoryText } from "./host/student/feedback-history/messages.hr";
import { announcementMessages } from "./host/institution/announcements/messages.hr";
import { usageMessages } from "./host/institution/usage-metrics/messages.hr";
import { workAccessMessages } from "./host/institution/work-access/messages.hr";
import { facultySettingsMessages } from "./host/institution/faculty-settings/messages.hr";
import { defaultsMessages } from "./host/institution/institution-config/messages.defaults.hr";
import { courseOpeningsMessages } from "./host/institution/course-openings/messages.hr";
import { deletionRequestsMessages } from "./host/institution/deletion-requests/messages.hr";
import { legalAddendumMessages } from "./host/institution/legal-addendum/messages.hr";
import { MESSAGES_HR as examTermsMessages } from "./host/institution/faculty-exam-terms/model";
import { newYearMessages } from "./host/institution/new-year/messages.hr";
import { myRightsMessages } from "./host/public/my-rights/messages.hr";
import { consumptionMessages } from "./host/operator/pilot-metrics/consumption/messages.hr";
import { CONSUMPTION } from "./host/operator/pilot-metrics/consumption/path";
import { pilotMetricsMessages } from "./host/operator/pilot-metrics/messages.hr";
import { infrastructureMessages } from "./host/operator/infrastructure/messages.hr";
import { ALARMS, APP_SWITCH, EDITOR_REPAIR, INFRASTRUCTURE, INFRASTRUCTURE_PERMISSION, LEGAL_ADDENDUM_PROPOSALS, LIVE_SESSIONS, movedFromOperator, OPERATOR_GUIDE, OPERATOR_SETTINGS, OPERATOR_TOOLS, OPERATOR_LOG, SECURITY_KEY, SYSTEM_EVENTS, SYSTEM_HEALTH, SYSTEM_TOPOLOGY } from "./host/operator/paths";
import { topologyPageMessages } from "./host/operator/topology/pageMessages.hr";
import { toolsMessages } from "./host/operator/tools/messages.hr";
import { operatorSettingsMessages } from "./host/operator/settings/messages.hr";
import { guideMessages } from "./host/operator/guide/messages.hr";
import { ADMIN_GUIDE, TEACHER_GUIDE } from "./host/help/guide";
import { teacherGuideHr } from "./host/teacher/guide/messages.hr";
import { adminGuideHr } from "./host/institution/guide/messages.hr";
import { editorRepairMessages } from "./host/operator/editor-repair/messages.hr";
import { addendumProposalsMessages } from "./host/operator/legal-addendum-proposals/messages.hr";
import { appSwitchMessages } from "./host/operator/app-switch/messages.hr";
import { MESSAGES_PATH } from "./host/poruke/path";
import { infrastructurePermissionMessages } from "./host/operator/infrastructure-permission/messages.hr";
import { liveSessionsMessages } from "./host/operator/sessions-live/messages.hr";
import { healthMessages } from "./host/operator/health/messages.hr";
import { alarmsMessages } from "./host/operator/alarms/messages.hr";
import { institutionsMessages } from "./host/operator/institutions/messages.hr";
import { INSTITUTIONS } from "./host/operator/institutions/path";
import { eventsMessages } from "./host/operator/events/messages.hr";
import { operatorLogMessages } from "./host/operator/operator-log/messages.hr";
import { securityKeyMessages } from "./host/operator/webauthn/messages.hr";
import { hostText } from "./text";
import { reviewMessages } from "./host/teacher/work/review/messages.hr";
import { qualCodingText } from "./host/student/qual-coding/messages.hr";
import { peerReviewText } from "./host/student/peer-review/messages.hr";
import { workTeamText } from "./host/student/work-team/messages.hr";
import { addinWordText } from "./host/student/addin-word/messages.hr";
import { deletionText } from "./host/student/work-deletion/messages.hr";
import { coursePageText } from "./host/student/courses/messages.hr";
import { teacherTeamText } from "./host/teacher/work-team/messages.hr";
import { teacherPeerReviewText } from "./host/teacher/peer-review/messages.hr";
import { codeTestsText } from "./host/teacher/code-tests/messages.hr";
import { analysisPageMessages } from "./host/analysis/messages.hr";
import { SECURITY_CONTACT_PATH, securityContactPage } from "./host/legal/security-contact";
import { INFO_PAGES } from "./host/public/pages/content.hr";
import { rubricAnalyticsMessages } from "./host/teacher/rubric-analytics/messages.hr";
import { isOldAddress, movedAddress, sharedMovedAddress } from "./host/addresses";

export {  type Base } from "./bases";

/** The base of every path: /aplikacija is the only prefix the app is served under (D-318). */
export function baseOf(_pathname: string): Base {
  return BASE;
}

/** The app's own path: the pathname without its base and without a trailing slash; "/" for the base itself. */
export function routeOf(pathname: string, base: Base): string {
  const rest = pathname === base || pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
  const trimmed = rest.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/**
 * The route for an address the browser shows. The edge (D-318, Preloader deploy/edge/routes.ts)
 * serves pages of the front at addresses of its own and the browser keeps them:
 * "/" is /naslovnica, a public page ("/pomoc", "/stanje" …) keeps its path, and
 * an address under the base is the front's own.
 */
export function browserRoute(pathname: string, base: Base): string {
  return pathname === "/" ? "/naslovnica" : routeOf(pathname, base);
}

/**
 * The host's route from Next's pathname (`usePathname()`, without the basePath)
 * and the browser's address (`browserPathname`, null on the server). The server
 * renders the path the edge rewrote to; in the browser, an edge address outside
 * the base ("/", "/pomoc") is not under the basePath, so the route comes from the
 * address itself. Without this, "/" rendered the landing page and hydrated as
 * sign-in or "Stranica ne postoji".
 */
export function hostRoute(nextPathname: string, browserPathname: string | null, base: Base): string {
  const underBase = browserPathname === null || browserPathname === base || browserPathname.startsWith(`${base}/`);
  return underBase ? routeOf(`${base}${nextPathname}`, base) : browserRoute(browserPathname, base);
}

/** The shell's role for a session role; an account kind without a space of its own has none. */
export function shellRole(role: AccountKind | null): ShellRole | null {
  if (role === "institution_admin") return "admin";
  if (role === "teacher" || role === "student") return role;
  return null;
}

export type PageKind = "studentHome" | "studentCourses" | "teacherCourses" | "teacherCourseCodes" | "mentoredWorks" | "pending";
export type Page = {
  /** The route; a segment in brackets ("/student/zadatak/[id]") is any one segment, as in app/(host)/. */
  readonly path: string;
  readonly label: string;
  readonly kind: PageKind;
  /** Roles that may open it; empty: everyone signed in. */
  readonly roles: readonly ShellRole[];
  /** The navigation item it marks as current, if any. */
  readonly current?: string;
  /** Opened without reading the session and outside the shell, as Ductus /stanje and /prijava. */
  readonly public?: boolean;
  /**
   * With `public`: a signed-in person still gets the shell (the host reads the session), a signed-out
   * one gets the page bare; no sign-in is forced. No page uses it now: "/kako-radi" (J-03, 28 Nov) went
   * bare for everyone with the Figma of 7 Dec.
   */
  readonly shellWhenSignedIn?: boolean;
  /**
   * Account kinds that alone may open it, whatever their shell role (NF-7 OA-1: the operator has
   * none); `roles` is then not read. Every other account is refused (NO_ACCESS), not led home.
   */
  readonly accounts?: readonly AccountKind[];
  /** NAZ-ULOGE-ADRESE: never the way back of the pages below it (parentOf), which keep their former parent. */
  readonly notParent?: true;
};

/** NF-7 OA-1: the operator's own page, the pilot's aggregate measures; the operator's home. */
export const OPERATOR_HOME = "/operater/mjerila-pilota";
export { ACTION_LOG, ALARMS, APP_SWITCH, EDITOR_REPAIR, INFRASTRUCTURE, INFRASTRUCTURE_PERMISSION, INSTITUTION_BRANDING, LEGAL_ADDENDUM_PROPOSALS, LIVE_SESSIONS, MOVED_FROM_OPERATOR, OPERATOR_GUIDE, OPERATOR_LOG, OPERATOR_SETTINGS, OPERATOR_TOOLS, PROBLEM_REPORTS, SECURITY_KEY, SYSTEM_EVENTS, SYSTEM_HEALTH, SYSTEM_TOPOLOGY } from "./host/operator/paths";
/**
 * OP-MREZNI-POCETNA: where the network engineer lands after sign-in. The pilot's measures (OPERATOR_HOME) refuse that
 * account (403 on all three reads), so its start is the system health, which reads two public probes.
 */
export const NETWORK_ENGINEER_START = SYSTEM_HEALTH;
/**
 * ARH-B2: each list names the accounts the server admits to the page's reads (Institution_server server/contracts/routes).
 * The /ops/* routes admit the platform's operator alone (its own account, second factor, allowed network) and refuse
 * the network engineer and the faculty's administrator, so their pages do not open to those two.
 */
export const OPERATOR_ACCOUNTS: readonly AccountKind[] = ["operator"];
/** OPER-PREKIDAC: the switch of the whole application is the operator's alone (ops.app-state.*). */
export const APP_SWITCH_ACCOUNTS: readonly AccountKind[] = ["operator"];
/** OPER-INFRA-DODJELA: the operator alone grants and revokes "infrastruktura" (ops.infrastructure-permissions.*). */
export const INFRASTRUCTURE_PERMISSION_ACCOUNTS: readonly AccountKind[] = ["operator"];
/** LM-POPRAVI-ADMIN-WEB-LOGIKA: the repair switch is the application administrator's (app-admin.lekta-editor-repair.*). */
export const EDITOR_REPAIR_ACCOUNTS: readonly AccountKind[] = ["app_admin"];
export const LEGAL_ADDENDUM_PROPOSALS_ACCOUNTS: readonly AccountKind[] = ["operator", "app_admin"];
/** ops.sessions-live.get for the operator, institution.sessions-live.get for the faculty's administrator; no one else. */
export const LIVE_SESSIONS_ACCOUNTS: readonly AccountKind[] = ["operator", "institution_admin"];
/** The network's tools and handbook: the network engineer's and the faculty's administrator's (Daniel 10. 12.), not the operator's. */
export const NETWORK_ACCOUNTS: readonly AccountKind[] = ["network_engineer", "institution_admin"];
/** The settings: read by the accounts above and by the application's administrator, who alone writes the level network_security (settings.*). */
export const SETTINGS_ACCOUNTS: readonly AccountKind[] = [...NETWORK_ACCOUNTS, "app_admin"];
/**
 * The state of the system (public probes) and the infrastructure board. The board's numbers need the grant "infrastruktura", which the operator does
 * not hold: it opens the board for the link to the page that grants it, and the board shows the server's refusal.
 */
export const SYSTEM_ACCOUNTS: readonly AccountKind[] = ["operator", "network_engineer", "institution_admin"];
/** The security key is any session's on the server (auth.webauthn-*); the settings link the application's administrator to it. */
export const SECURITY_KEY_ACCOUNTS: readonly AccountKind[] = [...SYSTEM_ACCOUNTS, "app_admin"];
/** M1.8: where a refused page leads, with the refusal ("Nemate ovlasti za ovaj prikaz"). */
export const NO_ACCESS = "/nema-ovlasti?kind=denied";
/** WEB-OPERATER-POCETNA: the operator's pages have no index of their own; this path forwards to the first one the account may open. */
export const OPERATOR_INDEX = "/operater";

/** Whether a route is a page's path: the same segments, a bracketed one standing for any. */
export function pathMatches(path: string, route: string): boolean {
  const want = path.split("/");
  const have = route.split("/");
  return want.length === have.length && want.every((w, i) => (/^\[\w+\]$/.test(w) ? (have[i] ?? "") !== "" : w === have[i]));
}

/** In the administrator's navigation, but open to every signed-in account (the registry office has no role); listed once below. */
const STUDENT_DATA_EXPORT_PATH = "/ustanova/izvoz-podataka";
const ROLES: readonly ShellRole[] = ["student", "teacher", "admin"];
const KINDS: Readonly<Record<string, PageKind>> = {
  "/student/moji-zadaci": "studentHome",
  "/student/moji-kolegiji": "studentCourses",
  "/nastavnik/moji-kolegiji": "teacherCourses",
  "/nastavnik/radovi-uz-mentora": "mentoredWorks",
};

/**
 * Every page: the navigation of each role (nav.ts), the pages of Ductus app/
 * reached from it, and "Kako Ductura radi" for everyone.
 */
export const PAGES: readonly Page[] = [
  // ARH-B2 (Daniel 21. 12., narrows QA-ADMIN-VIDI-OPERATER): the /operater places of the administrator's bar are pages
  // below, kept by account kind (`accounts`), never opened by the shell role alone.
  ...ROLES.flatMap((role) => navFor(role).filter((item) => item.href !== STUDENT_DATA_EXPORT_PATH && !item.href.includes("?") && !item.href.startsWith("/operater/")).map((item) => ({
    path: item.href, label: item.label, kind: KINDS[item.href] ?? "pending", roles: [role], current: item.href,
  }))),
  // NAZ-ULOGE-ADRESE: the notice of an assignment at each role's own address (the teacher's follows "novi" below).
  { path: "/student/zadatak/[id]", label: t.student.title, kind: "pending", roles: ["student"] },
  { path: "/student/upis-u-kolegij/[courseId]", label: t.student.enroll.title, kind: "pending", roles: ["student"], current: "/student/upis-u-kolegij" },
  // KOL-WEB-STRANICA: the student's course page, entered from Moji kolegiji by the course name.
  { path: "/student/moji-kolegiji/[courseId]", label: coursePageText.title, kind: "pending", roles: ["student"], current: "/student/moji-kolegiji" },
  // WEB-1404: the student's request for a mentor; in the rail only for final-year students (nav.ts, Daniel 3. 12.).
  { path: "/student/zahtjev-za-mentorstvo", label: hostText.mentorshipRequest, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // NF-S-ARHIVA-WEB: "Moja arhiva", the student's own works also of closed courses; reached from the bell's retention_warning.
  { path: "/student/moji-zadaci/arhiva", label: archiveText.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // ARH-D2: the trash of drafts and the deletion requests, linked on the works page.
  { path: "/student/moji-radovi/brisanje", label: deletionText.title, kind: "pending", roles: ["student"], current: "/student/moji-radovi" },
  // WEB-V19-DNEVNIK-STUDENT: the student's journal of a professional practice.  Entered from nav.ts (F4-V18-22-R01).
  // WEB-V19-DNEVNIK-MENTOR: the mentor's side of the journal, entered from N-16 by a link.
  { path: "/nastavnik/radovi-uz-mentora/dnevnik-prakse", label: hostText.mentorPracticeJournal, kind: "pending", roles: ["teacher"], current: "/nastavnik/radovi-uz-mentora" },
  // WEB-V19-GRUPA: the student's team on one assignment, entered from the assignment's notice by a link.
  { path: "/student/zadatak/[id]/moj-tim", label: workTeamText.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // PROC-DODATAK-WORD: linking one Word document to the assignment (addin-link-v1), entered from the assignment's notice by a link.
  { path: "/student/zadatak/[id]/dokument-iz-worda", label: addinWordText.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // WEB-V19-RECENZIJA-STUDENT: the student's anonymous peer review of one assignment, entered from the assignment's notice by a link.
  { path: "/student/zadatak/[id]/recenzija-radova", label: peerReviewText.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  { path: "/student/zadatak/[id]/recenzija-radova/primljene", label: peerReviewText.received.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  { path: "/student/zadatak/[id]/recenzija-radova/rad/[taskId]", label: peerReviewText.work.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // WEB-V19-GRUPA: the teacher's teams of one assignment, entered from the task's card in N-01 by a link.
  { path: "/nastavnik/zadatak/[assignmentId]/timovi", label: teacherTeamText.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-V19-RECENZIJA-NASTAVNIK: the teacher's peer-review round of one assignment, entered from the task's card in N-01 by a link.
  { path: "/nastavnik/zadatak/[assignmentId]/recenzija", label: teacherPeerReviewText.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-V21-KOD-TESTOVI-OBRAZAC: the teacher's code tests of one assignment, a standalone screen reached by its path.
  { path: "/nastavnik/zadatak/[assignmentId]/testovi", label: codeTestsText.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-V18-KODIRANJE-GRADIVO: the student's own material for qualitative coding.  Entered from nav.ts (F4-V18-22-R01).
  // WEB-V18-UPITNIK-ISPUNJAVANJE: the open questionnaires of the student's courses.  Entered from nav.ts (F4-V18-22-R01).
  // WEB-V18-KODIRANJE-IZVOZ: the student's own codebook and marked passages as JSON and CSV.  Entered from nav.ts (F4-V18-22-R01).
  // WEB-V18-KODIRANJE-OZNAKE: the codebook and the marking of one material (`?gradivo=`), entered from the material list.
  { path: "/student/kodiranje", label: qualCodingText.title, kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // ED-SKICA: a blank work kept only on the student's device.
  { path: "/student/skica/[skicaId]", label: "Skica", kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  // HOST-S1: the editor of one work.
  { path: "/student/radni-prostor/[assignmentId]", label: t.workspace.title, kind: "pending", roles: ["student"], current: "/student/nastavi-pisati" },
  { path: "/student/radni-prostor/[assignmentId]/predaja", label: t.submission.title, kind: "pending", roles: ["student"] },
  // HOST-S2: the steps of the submission (WEB-24..27).
  { path: "/student/radni-prostor/[assignmentId]/predaja/izjava", label: workText.declaration.title, kind: "pending", roles: ["student"] },
  { path: "/student/radni-prostor/[assignmentId]/predaja/pregled", label: workText.beforeSubmit.title, kind: "pending", roles: ["student"] },
  { path: "/student/radni-prostor/[assignmentId]/predaja/slanje", label: workText.submit.title, kind: "pending", roles: ["student"] },
  { path: "/student/radni-prostor/[assignmentId]/predaja/potvrda", label: workText.receipt.title, kind: "pending", roles: ["student"] },
  { path: "/student/radni-prostor/[assignmentId]/dnevnik-pristupa", label: t.accessLog.context, kind: "pending", roles: ["student"] },
  { path: "/student/radni-prostor/[assignmentId]/reprodukcija", label: t.replay.titleStudent, kind: "pending", roles: ["student"] },
  // PIL-P1-SASTAV-STUDENT: the student sees the same composition as the teacher (P-1 rule 2.2).
  { path: "/student/radni-prostor/[assignmentId]/podrijetlo-teksta", label: originText.title, kind: "pending", roles: ["student"] },
  // PIL-K-RAZGOVOR: the student's side of the teacher's interview preparation (N-14, WEB-1531).
  { path: "/student/radni-prostor/[assignmentId]/razgovor-o-radu", label: studentInterviewText.pageTitle, kind: "pending", roles: ["student"] },
  // IDE-T2: a short answer to the mentor's comment from a phone, without the editor.
  { path: "/student/radni-prostor/[assignmentId]/komentari", label: commentReplyText.pageTitle, kind: "pending", roles: ["student"] },
  // PODUDARNOST (D-260): the similarity check of the student's own work, before and after the submission.
  { path: "/student/radni-prostor/[assignmentId]/podudarnost", label: similarityMessages.title, kind: "pending", roles: ["student"] },
  { path: "/student/radni-prostor/[assignmentId]/povratno", label: feedbackHistoryText.title, kind: "pending", roles: ["student"] },
  // FUN-NAV-KOLEGIJI-KODOVI: its own page, "Kolegiji i kodovi za upis", with its own current (the item is added to nav.ts later).
  { path: COURSE_CODES_PATH, label: courseCodesMessages.title, kind: "teacherCourseCodes", roles: ["teacher"], current: COURSE_CODES_PATH },
  // Daniel 9. 12.: the page of one course, opened from its compact card on N-01.
  { path: "/nastavnik/moji-kolegiji/[courseId]", label: coursePageText.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-2143: N-04 "Popis studenata", reached from the course card (N-01).
  { path: "/nastavnik/moji-kolegiji/[courseId]/popis-studenata", label: courseStudentsMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // FUN-GRUPA-WEB: the teacher's page of one group, reached from the course roster (N-04).
  { path: "/nastavnik/moji-kolegiji/[courseId]/grupe/[grupa]", label: groupOverviewMessages.titleFallback, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // NTE-NOV-3: "Analitika rubrike" of one assignment, reached from the group overview.
  { path: "/nastavnik/moji-kolegiji/[courseId]/rubrika/[assignmentId]", label: rubricAnalyticsMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // FUN-BANKA-WEB-STRANICA: the teacher's own comment bank, without opening a work.
  { path: "/nastavnik/banka-komentara", label: bankPageMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // PIL-K-ZBIRNO: the course aggregate (N-17), reached from the course roster (N-04).
  { path: "/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled", label: courseAggregateMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/moji-kolegiji/[courseId]/prijenos-zadataka", label: courseCopyMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // KOL-WEB-PRAVILA: the teacher's form "Kako se polaže" of one course, reached from the course card (N-01).
  { path: "/nastavnik/moji-kolegiji/[courseId]/kako-se-polaze", label: courseRulesMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-V18-UPITNIK-IZVOZ: the export of a questionnaire's responses (JSON and CSV); the author's list links here.
  { path: "/nastavnik/upitnici/[questionnaireId]/izvoz", label: questionnaireExportText.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]", label: t.liveView.context, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/reprodukcija", label: t.replay.titleTeacher, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/predaja", label: workText.receipt.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/usporedba", label: n11Messages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/sazetak", label: n10Messages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/priprema-razgovora", label: interviewMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-NUZ-PG (NF-5 PG-1): one review of the work, reached from the work's views.
  { path: "/nastavnik/rad/[id]/pregled", label: reviewMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/podudarnost", label: similarityMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/rad/[id]/konzultacije", label: consultationMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/zadatak/novi", label: t.teacher.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // After "novi", so that address stays the form: a bracketed segment matches any one.
  { path: "/nastavnik/zadatak/[assignmentId]", label: t.student.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji", notParent: true },
  { path: "/nastavnik/zadatak/[assignmentId]/uredi", label: t.teacher.newVersion.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/nastavnik/zadatak/[assignmentId]/rad/[documentId]/jezik", label: t.teacher.workLanguageException.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // HOST-T3: N-13 "Produljenje roka" (WEB-1113), reached from the overview page (N-17).
  { path: "/nastavnik/zadatak/[assignmentId]/produljenje", label: hostText.deadlineExtensions, kind: "pending", roles: ["teacher"], current: "/nastavnik/zbirni-pregled" },
  // WEB-2163: N-18 "Izvoz za Merlin", reached from the course card (N-01).
  { path: "/nastavnik/zadatak/[assignmentId]/merlin", label: merlinMessages.title, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // PIL-D2-PREDAJE: the submissions of one assignment (WEB-1502), reached from the course card (N-01).
  { path: "/nastavnik/zadatak/[assignmentId]/predaje", label: submissionsMessages.pageTitle, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  // WEB-V15-STRANICA: "Statistička analiza", not in the navigation (hidden until the server switches the function on).
  { path: "/student/statisticka-analiza", label: analysisPageMessages.title, kind: "pending", roles: ["student"] },
  { path: "/nastavnik/statisticka-analiza", label: analysisPageMessages.title, kind: "pending", roles: ["teacher"] },
  { path: HOW_IT_WORKS_HREF, label: t.shell.howItWorks, kind: "pending", roles: [], current: HOW_IT_WORKS_HREF, public: true },
  // WEB-1804 (M11.5): interface language, name and notifications, for everyone signed in.
  { path: "/profil", label: profileHr.title, kind: "pending", roles: [] },
  // WEB-1302: the registry office requests a student's data export, the administrator starts it;
  // open to everyone signed in, since the registry office has no role of its own and the server decides.
  { path: STUDENT_DATA_EXPORT_PATH, label: studentDataExportMessages.title, kind: "pending", roles: [], current: STUDENT_DATA_EXPORT_PATH },
  // The faculty's settings, thresholds, milestone and work templates and the thesis list are items of the flat
  // administrator bar (nav.ts); the assistant's settings (NF-7 OA-9, read only) and the institution level of the
  // settings (ARH-E5) are reached from the settings page.
  { path: "/ustanova/postavke-fakulteta/asistent", label: facultySettingsMessages.assistant.title, kind: "pending", roles: ["admin"], current: "/ustanova/postavke-fakulteta" },
  { path: "/ustanova/postavke-fakulteta/zadane-vrijednosti", label: defaultsMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/postavke-fakulteta" },
  // NF-A-OTVARANJA-WEB: the courses teachers opened, decided by the administrator; reached from the overview's settings links.
  { path: "/ustanova/otvoreni-kolegiji", label: courseOpeningsMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  { path: "/ustanova/ispitni-rokovi", label: examTermsMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  { path: "/ustanova/zahtjevi-za-brisanje", label: deletionRequestsMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // ARH-D3: the institution's legal addendum, proposed by its administrator; reached from the overview's settings links.
  { path: "/ustanova/pravni-dodatak", label: legalAddendumMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // NF-A-NOVA-GODINA-WEB: the new academic year in four steps, for the administrator; reached from the overview's settings links.
  { path: "/ustanova/nova-godina", label: newYearMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // PIL-KORISTENJE-WEB: the aggregate view of use (institution.usage-metrics.get); reached from the overview's settings links.
  { path: "/ustanova/koristenje-sustava", label: usageMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // NF-A-OBAVIJEST-WEB: the administrator's notice to teachers, students, a year of study or a course (notifications.institution-announcements.post).
  { path: "/ustanova/obavijesti", label: announcementMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // NF-A-TRAG-PRISTUPA-WEB: who opened which work and when (institution.work-access.get); reached from the overview's settings links.
  { path: "/ustanova/trag-pristupa", label: workAccessMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // WEB-MENTOR-OPTEREC: how many mentees and reviews waiting each mentor has; reached from the overview's settings links.
  { path: "/ustanova/opterecenje-mentora", label: mentorWorkloadMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // NF-A-IZVJESCE-DEKANAT-WEB: the aggregate report of the theses for the dean's office; reached from the overview's settings links.
  { path: "/ustanova/izvjesce-za-dekanat", label: thesisReportMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // NF-A-UVOZ-NASTAVNIKA-WEB: the import of teachers from a CSV list; reached from the overview's settings links.
  { path: "/ustanova/uvoz-nastavnika", label: teacherImportMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // WEB-LEKTA-USTANOVA: which institutions and studies Lekta has a profile for; reached from the overview's settings links.
  { path: "/ustanova/pokrivenost-profila", label: coverageMessages.title, kind: "pending", roles: ["admin"], current: "/ustanova/pregled" },
  // WEB-LEKTA-IZVORI: the work against the student's own sources, in the browser only; reached from Lekta's tools.
  // WEB-LEKTA-DOCX: the whole Lekta report of a .docx by the rules of the student's faculty, in the browser only; reached from Lekta's tools.
  { path: "/student/lektini-alati/izvjestaj", label: izvjestajMessages.title, kind: "pending", roles: ["student"], current: "/student/lektini-alati" },
  // WEB-LEKTA-POPRAVAK: the automatic repair of the form of a .docx, in the browser only; reached from Lekta's tools.
  { path: "/student/lektini-alati/popravak", label: popravakMessages.title, kind: "pending", roles: ["student"], current: "/student/lektini-alati" },
  { path: "/student/lektini-alati/izvori", label: izvoriMessages.title, kind: "pending", roles: ["student"], current: "/student/lektini-alati" },
  // WEB-LEKTA-POVIJEST: progress between the versions of a work and the mentor's Word comments as tasks, in the browser only; reached from Lekta's tools.
  { path: "/student/lektini-alati/povijest", label: povijestMessages.title, kind: "pending", roles: ["student"], current: "/student/lektini-alati" },
  // WEB-V22-RUTE: the trial ISVU roster link, for the administrator, the grade export (teacher of the course) and the public entry from Studomat.
  { path: "/nastavnik/moji-kolegiji/[courseId]/izvoz-ocjena-u-isvu", label: pageLabelsHr.isvuGrades, kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/ulaz/studomat", label: pageLabelsHr.studomatEntry, kind: "pending", roles: [], public: true },
  // UPUTE-NASTAVNIK-ADMIN: the teacher's and the administrator's guides, static text; reached from the rail's foot.
  { path: TEACHER_GUIDE, label: teacherGuideHr.title, kind: "pending", roles: ["teacher"], current: TEACHER_GUIDE },
  { path: ADMIN_GUIDE, label: adminGuideHr.title, kind: "pending", roles: ["admin"], current: ADMIN_GUIDE },
  // NF-7 OA-5: "Moja prava", static help for everyone signed in.
  { path: "/student/moji-materijali", label: "Moji materijali", kind: "pending", roles: ["student"], current: "/student/moji-kolegiji" },
  { path: "/student/moji-zahtjevi", label: "Moji zahtjevi", kind: "pending", roles: ["student"], current: "/student/moji-zadaci" },
  { path: "/moje-prijave", label: "Moje prijave problema", kind: "pending", roles: [] },
  { path: "/nastavnik/moji-kolegiji/[courseId]/radne-ocjene", label: "Knjiga radnih ocjena", kind: "pending", roles: ["teacher"], current: "/nastavnik/moji-kolegiji" },
  { path: "/ustanova/pravila-ai", label: "Pravila umjetne inteligencije", kind: "pending", roles: ["admin"], current: "/ustanova/postavke-fakulteta" },
  { path: "/operater/izlazak-ustanove", label: "Izlazak ustanove", kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: INSTITUTIONS },
  { path: "/moja-prava", label: myRightsMessages.title, kind: "pending", roles: [], current: "/moja-prava" },
  // PORUKE-WEB: the conversations of everyone signed in (any role of the institution), reached from the bell; the server decides who may read and write.
  { path: MESSAGES_PATH, label: pageLabelsHr.conversations, kind: "pending", roles: [], current: MESSAGES_PATH },
  { path: `${MESSAGES_PATH}/[conversationId]`, label: pageLabelsHr.conversation, kind: "pending", roles: [], current: MESSAGES_PATH },
  // WEB-NUZ-OPERATER (NF-7 OA-1, OA-12): the operator's view of the institution, the pilot's aggregates only.
  // ARH-B2: each page under /operater opens to the accounts the server admits to its reads.
  { path: OPERATOR_HOME, label: pilotMetricsMessages.title, kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: OPERATOR_HOME },
  // NF-O-POTROSNJA-WEB: seats and use per institution and month; reached from the pilot's measures.
  { path: CONSUMPTION, label: consumptionMessages.title, kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: CONSUMPTION },
  // NF-O-USTANOVE-WEB: the console of institutions (list, new institution, state of onboarding); the server decides each read and write.
  { path: INSTITUTIONS, label: institutionsMessages.title, kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: INSTITUTIONS },
  // NF-O-STRANICE-PRAVA: the log of actions, the problem reports and the institution's mark (NF-7 OA-3, OA-7,
  // WEB-USTANOVA-ZNAK) are the administrator's pages of the navigation above, no longer the operator's.
  // F4-PM2-R16 (E2): the operator's pages: the state of the system, its events and the confirmation by a security key.
  { path: SYSTEM_HEALTH, label: healthMessages.title, kind: "pending", roles: [], accounts: SYSTEM_ACCOUNTS, current: SYSTEM_HEALTH },
  { path: SYSTEM_TOPOLOGY, label: topologyPageMessages.title, kind: "pending", roles: [], accounts: SYSTEM_ACCOUNTS, current: SYSTEM_TOPOLOGY },
  // DIZ-INFRA: the board of the servers' load; the server opens it only to an account with the grant "infrastruktura".
  { path: INFRASTRUCTURE, label: infrastructureMessages.title, kind: "pending", roles: [], accounts: SYSTEM_ACCOUNTS, current: INFRASTRUCTURE },
  { path: SYSTEM_EVENTS, label: eventsMessages.title, kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: SYSTEM_EVENTS },
  { path: OPERATOR_LOG, label: operatorLogMessages.title, kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: OPERATOR_LOG },
  // NF-O-ALARMI-WEB: the alarms and incidents, reached from the state of the system.
  { path: ALARMS, label: alarmsMessages.title, kind: "pending", roles: [], accounts: OPERATOR_ACCOUNTS, current: ALARMS },
  { path: SECURITY_KEY, label: securityKeyMessages.title, kind: "pending", roles: [], accounts: SECURITY_KEY_ACCOUNTS, current: SECURITY_KEY },
  // WEB-OP-SESIJE-UZIVO: the live sessions; the operator reads every institution, the administrator only their own (the server decides).
  { path: LIVE_SESSIONS, label: liveSessionsMessages.title, kind: "pending", roles: [], accounts: LIVE_SESSIONS_ACCOUNTS, current: LIVE_SESSIONS },
  // MI-ALATI-WEB: the audited tools; the faculty's administrator has all the network engineer has (Daniel 10. 12.), the server decides each run.
  { path: OPERATOR_TOOLS, label: toolsMessages.title, kind: "pending", roles: [], accounts: NETWORK_ACCOUNTS, current: OPERATOR_TOOLS },
  // MI-POSTAVKE: the network engineer's settings in one place, open to the faculty's administrator as well (Daniel 10. 12.:
  // the administrator has everything the network engineer has) and to the application's administrator (SRV #1860); the server decides each level.
  { path: OPERATOR_SETTINGS, label: operatorSettingsMessages.title, kind: "pending", roles: [], accounts: SETTINGS_ACCOUNTS, current: OPERATOR_SETTINGS },
  // MI-UPUTE: the network engineer's handbook, static text.
  { path: OPERATOR_GUIDE, label: guideMessages.title, kind: "pending", roles: [], accounts: NETWORK_ACCOUNTS, current: OPERATOR_GUIDE },
  // OPER-PREKIDAC (Daniel 10. 12.): one switch for the whole system, so the operator alone opens it, not the faculty's
  // administrator (APP_SWITCH_ACCOUNTS); the server still refuses everyone else (403).
  { path: APP_SWITCH, label: appSwitchMessages.title, kind: "pending", roles: [], accounts: APP_SWITCH_ACCOUNTS, current: APP_SWITCH },
  // LM-POPRAVI-ADMIN-WEB-LOGIKA (Daniel 19. 12.): Lekta's repair in the editor per faculty, in the application administrator's interface.
  { path: EDITOR_REPAIR, label: editorRepairMessages.title, kind: "pending", roles: [], accounts: EDITOR_REPAIR_ACCOUNTS, current: EDITOR_REPAIR },
  // ARH-D3 (D-301): the legal addenda that wait for the platform's lawyer; the server refuses the faculty's administrator (403).
  { path: LEGAL_ADDENDUM_PROPOSALS, label: addendumProposalsMessages.title, kind: "pending", roles: [], accounts: LEGAL_ADDENDUM_PROPOSALS_ACCOUNTS, current: LEGAL_ADDENDUM_PROPOSALS },
  // OPER-INFRA-DODJELA (Daniel 10. 12.): granting and revoking "infrastruktura", reached from the infrastructure board,
  // so it marks that item; the operator alone (INFRASTRUCTURE_PERMISSION_ACCOUNTS), the server refuses everyone else (403).
  { path: INFRASTRUCTURE_PERMISSION, label: infrastructurePermissionMessages.title, kind: "pending", roles: [], accounts: INFRASTRUCTURE_PERMISSION_ACCOUNTS, current: INFRASTRUCTURE },
  // DAN-1520: the public home page after the owner's concept; public, it is the way in.
  { path: "/naslovnica", label: workText.landing.header.home, kind: "pending", roles: [], public: true },
  { path: "/stanje", label: t.statusPage.pageTitle, kind: "pending", roles: [], public: true },
  { path: "/prijava", label: hostText.signIn, kind: "pending", roles: [], public: true },
  // M1.8: 401/403 and an ended session; public, since an ended session cannot be read.
  { path: "/nema-ovlasti", label: accessDeniedHr.pageTitle, kind: "pending", roles: [], public: true },
  // WEB-1805 (M11.6, F-03): the accessibility statement; public, as the law asks.
  { path: "/pristupacnost", label: t.shell.accessibilityStatement, kind: "pending", roles: [], public: true },
  // DEMO-1: what the app is and the way to the demo; public, it reads no session.
  { path: "/o-aplikaciji", label: t.landing.demo.pageTitle, kind: "pending", roles: [], public: true },
  // D-318 (DAN-1574): the five public information pages of the address map; public, they read no session.
  ...INFO_PAGES.map((page): Page => ({ path: page.path, label: page.title, kind: "pending", roles: [], public: true })),
  // SIG-PRIJAVA-RANJIVOSTI: how to report a vulnerability; public, it reads no session.
  { path: SECURITY_CONTACT_PATH, label: securityContactPage.title, kind: "pending", roles: [], public: true },
  // WEB-1302: the student's one-time download; public, the token in the link is the only key.
  { path: "/izvoz-podataka/[token]", label: studentDataDownloadMessages.labels.title, kind: "pending", roles: [], public: true },
  // WEB-2111 (R-41, V-5, C-6): the check of a receipt; public, anyone holding the receipt checks it.
  { path: VERIFY_PATH, label: publicVerificationHr.title, kind: "pending", roles: [], public: true },
];

/** The public page of a route, or null when the route needs the session. */
export function publicPage(route: string): Page | null {
  return PAGES.find((p) => p.public === true && pathMatches(p.path, route)) ?? null;
}

export type Resolved =
  | { readonly kind: "redirect"; readonly to: string }
  | { readonly kind: "page"; readonly page: Page }
  | { readonly kind: "noRole" }
  | { readonly kind: "notFound" };

/** A faculty address names a view of the existing home, using the slug from /me. */
export function signedInHome(role: ShellRole | null, institutionSlug: string | null): string {
  const home = homeHref(role);
  return institutionSlug !== null && (role === "student" || role === "teacher")
    ? `/fakultet/${institutionSlug}${home}`
    : home;
}

/** Whether a page kept by account opens to these accounts; a page without `accounts` is left to its roles. */
function admits(page: Page, accounts: readonly AccountKind[]): boolean {
  return page.accounts === undefined || page.accounts.some((kind) => accounts.includes(kind));
}

/** The first page under /operater the account may open; null when it opens none. */
function accountStart(accounts: readonly AccountKind[]): string | null {
  if (accounts.includes("operator")) return OPERATOR_HOME;
  if (NETWORK_ACCOUNTS.some((kind) => accounts.includes(kind))) return NETWORK_ENGINEER_START;
  return accounts.includes("app_admin") ? EDITOR_REPAIR : null;
}

/** ARH-B2: the places of a bar without those the server refuses to the account. */
export function placesFor(bar: NavBar | null, t: Parameters<typeof navFor>[1], accounts: readonly AccountKind[]): ReturnType<typeof navFor> {
  return navFor(bar, t).filter((item) => {
    const page = PAGES.find((p) => p.path === item.href);
    return page === undefined || admits(page, accounts);
  });
}

/**
 * What a path shows to a role. "/" leads to the role's own home; a page of
 * another role leads there too, since the server would refuse its reads
 * anyway. Without a role only "Kako Ductura radi" and the plain home remain,
 * and for an account without one (`accounts`: the operator, the network engineer, the application administrator) its own page.
 * A page kept for some account kinds refuses every other account.
 */
export function resolve(
  route: string,
  role: ShellRole | null,
  accounts: readonly AccountKind[] = [],
  institutionSlug: string | null = null,
): Resolved {
  const home = signedInHome(role, institutionSlug);
  const start = role === null ? accountStart(accounts) : null;
  if (route === "/") {
    if (start !== null) return { kind: "redirect", to: start };
    return role === null ? { kind: "noRole" } : { kind: "redirect", to: home };
  }
  // NF-O-STRANICE-PRAVA, OP-EKRAN-STANJE: an old /operater address of a page that moved or was merged into another.
  // NAZ-ULOGE-ADRESE: an old address of one role's page leads to its new one (next.config.ts answers it 308 on a
  // load); the page's own access then holds there. An old address two roles opened leads to the asking role's own.
  const moved = movedFromOperator(route) ?? movedAddress(route) ?? sharedMovedAddress(route, role);
  if (moved !== null) return { kind: "redirect", to: moved };
  if (isOldAddress(route)) {
    if (start !== null) return { kind: "redirect", to: start };
    return role === null ? { kind: "redirect", to: "/" } : { kind: "redirect", to: home };
  }
  if (route === OPERATOR_INDEX) {
    const first = accountStart(accounts);
    return first === null ? { kind: "notFound" } : { kind: "redirect", to: first };
  }
  const facultyHome = /^\/fakultet\/[a-z0-9-]{2,32}\/(?:student\/moji-zadaci|nastavnik\/moji-kolegiji)$/.test(route);
  if (facultyHome && route !== home) {
    if (start !== null) return { kind: "redirect", to: start };
    return role === null ? { kind: "noRole" } : { kind: "redirect", to: home };
  }
  const pagePath = facultyHome ? homeHref(role) : route;
  const page = PAGES.find((p) => pathMatches(p.path, pagePath));
  if (page === undefined) return { kind: "notFound" };
  if (page.accounts !== undefined) {
    return admits(page, accounts) ? { kind: "page", page } : { kind: "redirect", to: NO_ACCESS };
  }
  if (page.roles.length === 0 || (role !== null && page.roles.includes(role))) return { kind: "page", page };
  // IDN-17: a person without the student role joins a course as a student from their own space; the server decides who may.
  if (page.path === "/student/upis-u-kolegij" && role !== null && !accounts.includes("student")) return { kind: "page", page };
  return role === null ? { kind: "redirect", to: "/" } : { kind: "redirect", to: home };
}

/**
 * Which bar draws a page (Figma 7. 12.): the operator's on the /operater pages when the account is the operator's, the
 * network engineer's or the application administrator's; else the role's own. An administrator keeps theirs on the
 * /operater pages, of which it lists those the account may open.
 */
export function barFor(route: string, role: ShellRole | null, accounts: readonly AccountKind[] = []): NavBar | null {
  const own = (["operator", "network_engineer", "app_admin"] as const).some((kind) => accounts.includes(kind));
  if (!own || accounts.includes("institution_admin")) return role;
  return route.startsWith("/operater/") || navFor("operator").some((item) => route === item.href) ? "operator" : role;
}

/** Breadcrumb of a page: none on the role's own home, else the page's label. */
export function crumbsOf(page: Page, role: ShellRole | null): readonly string[] {
  return page.path === homeHref(role) ? [] : [page.label];
}

/**
 * VIZ-MOB-TRAKA-1: where the back link of the top row at 640 px and below leads: the nearest
 * page above the route the role may open, else the role's home; none on the home itself.
 */
export function parentOf(route: string, role: ShellRole | null): { path: string; page: Page } | null {
  const home = homeHref(role);
  if (route === home) return null;
  const opens = (page: Page) => page.public !== true && page.accounts === undefined && page.notParent !== true
    && (page.roles.length === 0 || (role !== null && page.roles.includes(role)));
  const parts = route.split("/").filter(Boolean);
  for (let n = parts.length - 1; n > 0; n -= 1) {
    const up = `/${parts.slice(0, n).join("/")}`;
    const page = PAGES.find((p) => pathMatches(p.path, up) && opens(p));
    if (page !== undefined) return { path: up, page };
  }
  const page = PAGES.find((p) => p.path === home);
  return page === undefined ? null : { path: home, page };
}

/**
 * The app path a link leads to when the app should open it itself, else null
 * (the browser follows it: another origin, the preloader's or the admin's
 * pages, the server). Links of the screens are written without the base
 * ("/student/moji-zadaci"), the shell's with it ("/aplikacija/student/moji-zadaci"); both open here.
 */
export function internalRoute(href: string, base: Base): string | null {
  if (!href.startsWith("/") || href.startsWith("//")) return null;
  const path = href.split(/[?#]/, 1)[0] ?? "";
  const own = path === base || path.startsWith(`${base}/`) ? routeOf(path, base) : path;
  // NAZ-ULOGE-ADRESE: a link of an old address opens the page's new one; one two roles opened is forwarded by resolve.
  const moved = movedAddress(own);
  if (moved !== null) return `${moved}${href.slice(path.length)}`;
  if (own !== path) return `${own}${href.slice(path.length)}`;
  if (path === "/" || movedFromOperator(path) !== null || isOldAddress(path) || PAGES.some((p) => pathMatches(p.path, path))) return path;
  return null;
}
