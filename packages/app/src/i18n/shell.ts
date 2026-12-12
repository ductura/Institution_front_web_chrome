import { navFor, type NavBar, type ShellRole } from "../../../../src/components/shell/nav.ts";

import type { Page } from "../routes";
import type { Catalogues } from "./catalogue";
import { roleName } from "./page-names";

type Label = (c: Catalogues) => string;

/** Pages outside the navigation whose label is a catalogue text, by path (the same texts as PAGES in routes.ts). */
const LABELS: Readonly<Record<string, Label>> = {
  "/preuzimanja": (c) => c.app.pages.infoDownloads,
  "/pomoc": (c) => c.app.pages.infoHelp,
  "/kontakt": (c) => c.app.pages.infoContact,
  "/uvjeti-koristenja": (c) => c.app.pages.infoTerms,
  "/privatnost": (c) => c.app.pages.infoPrivacy,
  "/student/zadatak/[id]": (c) => c.t.student.title,
  "/student/upis-u-kolegij/[courseId]": (c) => c.t.student.enroll.title,
  "/student/moji-kolegiji/[courseId]": (c) => c.app.pages.studentCourse,
  "/student/radni-prostor/[assignmentId]": (c) => c.t.workspace.title,
  "/student/radni-prostor/[assignmentId]/predaja": (c) => c.t.submission.title,
  "/student/radni-prostor/[assignmentId]/predaja/izjava": (c) => c.work.declaration.title,
  "/student/radni-prostor/[assignmentId]/predaja/pregled": (c) => c.work.beforeSubmit.title,
  "/student/radni-prostor/[assignmentId]/predaja/slanje": (c) => c.work.submit.title,
  "/student/radni-prostor/[assignmentId]/predaja/potvrda": (c) => c.work.receipt.title,
  "/student/radni-prostor/[assignmentId]/dnevnik-pristupa": (c) => c.t.accessLog.context,
  "/student/radni-prostor/[assignmentId]/reprodukcija": (c) => c.t.replay.titleStudent,
  "/student/radni-prostor/[assignmentId]/podrijetlo-teksta": (c) => c.app.pages.originComposition,
  "/student/radni-prostor/[assignmentId]/kako-vidi-nastavnik": (c) => c.app.pages.studentTeacherView,
  "/student/radni-prostor/[assignmentId]/razgovor-o-radu": (c) => c.app.pages.studentInterview,
  "/nastavnik/kolegiji-i-kodovi": (c) => c.app.pages.courseCodes,
  "/nastavnik/moji-kolegiji/[courseId]": (c) => c.app.pages.teacherCourse,
  "/nastavnik/moji-kolegiji/[courseId]/popis-studenata": (c) => c.app.pages.courseStudents,
  "/nastavnik/moji-kolegiji/[courseId]/grupe/[grupa]": (c) => c.app.pages.groupOverview,
  "/nastavnik/banka-komentara": (c) => c.app.pages.commentBankPage,
  "/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled": (c) => c.app.pages.courseAggregate,
  "/nastavnik/moji-kolegiji/[courseId]/prijenos-zadataka": (c) => c.app.pages.courseCopy,
  "/nastavnik/moji-kolegiji/[courseId]/kako-se-polaze": (c) => c.app.pages.courseRules,
  "/nastavnik/rad/[id]": (c) => c.t.liveView.context,
  "/nastavnik/rad/[id]/reprodukcija": (c) => c.t.replay.titleTeacher,
  "/nastavnik/rad/[id]/predaja": (c) => c.work.receipt.title,
  "/nastavnik/rad/[id]/konzultacije": (c) => c.app.pages.consultations,
  "/nastavnik/rad/[id]/usporedba": (c) => c.app.pages.versionComparison,
  "/nastavnik/rad/[id]/sazetak": (c) => c.app.pages.processSummary,
  "/nastavnik/rad/[id]/priprema-razgovora": (c) => c.app.pages.interviewPreparation,
  "/nastavnik/rad/[id]/pregled": (c) => c.app.pages.workReview,
  "/nastavnik/zadatak/novi": (c) => c.t.teacher.title,
  "/nastavnik/zadatak/[assignmentId]": (c) => c.t.student.title,
  "/nastavnik/zadatak/[assignmentId]/uredi": (c) => c.t.teacher.newVersion.title,
  "/nastavnik/zadatak/[assignmentId]/rad/[documentId]/jezik": (c) => c.t.teacher.workLanguageException.title,
  "/nastavnik/zadatak/[assignmentId]/produljenje": (c) => c.app.host.deadlineExtensions,
  "/nastavnik/zadatak/[assignmentId]/merlin": (c) => c.app.pages.merlinExport,
  "/nastavnik/zadatak/[assignmentId]/predaje": (c) => c.app.pages.assignmentSubmissions,
  "/student/zahtjev-za-mentorstvo": (c) => c.app.host.mentorshipRequest,
  "/student/dnevnik-prakse": (c) => c.app.host.practiceJournal,
  "/student/gradivo-za-kodiranje": (c) => c.app.host.qualMaterials,
  "/student/upitnici": (c) => c.app.host.questionnaires,
  "/student/izvoz-kodiranja": (c) => c.app.host.qualExport,
  "/student/kodiranje": (c) => c.app.host.qualCoding,
  "/nastavnik/upitnici/[questionnaireId]/izvoz": (c) => c.app.host.questionnaireExport,
  "/nastavnik/radovi-uz-mentora/dnevnik-prakse": (c) => c.app.host.mentorPracticeJournal,
  "/student/zadatak/[id]/moj-tim": (c) => c.app.host.workTeam,
  "/nastavnik/zadatak/[assignmentId]/timovi": (c) => c.app.host.workTeams,
  "/nastavnik/zadatak/[assignmentId]/recenzija": (c) => c.app.host.teacherPeerReview,
  "/nastavnik/zadatak/[assignmentId]/testovi": (c) => c.app.host.teacherCodeTests,
  "/student/zadatak/[id]/recenzija-radova": (c) => c.app.host.peerReview,
  "/student/zadatak/[id]/recenzija-radova/primljene": (c) => c.app.host.peerReviewReceived,
  "/student/zadatak/[id]/recenzija-radova/rad/[taskId]": (c) => c.app.host.peerReviewWork,
  "/kako-radi": (c) => c.t.shell.howItWorks,
  "/naslovnica": (c) => c.work.landing.header.home,
  "/stanje": (c) => c.t.statusPage.pageTitle,
  "/prijava": (c) => c.app.host.signIn,
  "/nema-ovlasti": (c) => c.app.accessDenied.pageTitle,
  "/profil": (c) => c.app.profile.title,
  "/pristupacnost": (c) => c.t.shell.accessibilityStatement,
  "/o-aplikaciji": (c) => c.t.landing.demo.pageTitle,
  "/ustanova/izvoz-podataka": (c) => c.app.pages.studentDataExport,
  "/izvoz-podataka/[token]": (c) => c.app.pages.studentDataDownload,
  "/provjera": (c) => c.app.pages.receiptCheck,
  "/ustanova/pragovi-podrijetla": (c) => c.app.pages.originThresholds,
  "/ustanova/postavke-fakulteta": (c) => c.app.pages.facultySettings,
  "/ustanova/postavke-fakulteta/asistent": (c) => c.app.pages.facultyAssistant,
  "/ustanova/otvoreni-kolegiji": (c) => c.app.pages.courseOpenings,
  "/ustanova/pokrivenost-profila": (c) => c.app.pages.profileCoverage,
  "/student/lektini-alati": (c) => c.app.pages.lektaTools,
  "/ustanova/predlozak-etapa": (c) => c.app.pages.milestoneTemplate,
  "/ustanova/zavrsni-radovi": (c) => c.app.pages.thesisOverview,
  "/ustanova/predlozak-rada": (c) => c.app.pages.workTemplate,
  "/moja-prava": (c) => c.app.pages.myRights,
  "/ustanova/isvu": (c) => c.app.pages.isvuImport,
  "/nastavnik/moji-kolegiji/[courseId]/izvoz-ocjena-u-isvu": (c) => c.app.pages.isvuGrades,
  "/student/statisticka-analiza": (c) => c.app.pages.analysis,
  "/nastavnik/statisticka-analiza": (c) => c.app.pages.analysis,
  "/ulaz/studomat": (c) => c.app.pages.studomatEntry,
  "/operater/mjerila-pilota": (c) => c.app.pages.pilotMetrics,
  "/operater/stanje-sustava": (c) => c.app.pages.systemHealth,
  "/operater/infrastruktura": (c) => c.app.pages.infrastructure,
  "/operater/dogadaji": (c) => c.app.pages.systemEvents,
  "/operater/sigurnosni-kljuc": (c) => c.app.pages.securityKey,
  "/operater/aktivne-sesije": (c) => c.app.pages.liveSessions,
  "/operater/alati": (c) => c.app.pages.operatorTools,
  "/operater/postavke": (c) => c.app.pages.operatorSettings,
  "/operater/upute": (c) => c.app.pages.operatorGuide,
};

/**
 * The label of a page in the current interface language: the navigation's
 * own label, the name the role has for it (page-names.ts), a catalogue text for the pages above, else the page's label as
 * written in routes.ts.
 */
export function navLabel(page: Page, role: NavBar | null, c: Catalogues): string {
  const item = navFor(role, c.t).find((i) => page.path === i.href);
  if (item !== undefined) return item.label;
  return roleName(page.path, role, c) ?? LABELS[page.path]?.(c) ?? page.label;
}
