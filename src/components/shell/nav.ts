import { messagesHr, type Messages } from "../../../locales/hr.ts";

/**
 * The side navigation of the design v3 shell (#476 6314969336, I3): which
 * items a role sees. The role is the one the server read for the page; the
 * browser never chooses it. Only routes that exist are listed, so no item
 * leads to a 404 (a unit test checks every href against `app/`).
 */
export type ShellRole = "teacher" | "student" | "admin";

/**
 * The bar a page is drawn with: a role's own, or the operator's. The operator (`operator: true` in
 * profile.me.get), the network engineer and the application administrator have no shell role, so
 * their bar is chosen by the page (`barFor` in routes.ts).
 */
export type NavBar = ShellRole | "operator";

export type NavItem = {
  href: string;
  label: string;
  /** VIZ-TRAKA-VAL-A: "more" places sit in the rail's group "Ostalo", folded until opened. */
  group?: "more";
  /** DIZ-IZBORNIK-ULAZI: neighbouring places of one section sit together under its name. */
  section?: string;
  /** Daniel 3. 12.: a place only some people of the role have (see `NavOptions`). */
  only?: "mentorship";
};

export type NavOptions = {
  /**
   * Daniel 3. 12.: "Zahtjev za mentorstvo" is for students in the final year of the
   * undergraduate or the graduate study. Only the server knows the year and level, so the
   * place stays hidden until it says the student may ask for a mentor.
   */
  mentorship?: boolean;
};

/** The query parameter of "Moji zadaci" that opens the first-visit guide again. */
export const GUIDE_AGAIN = "vodic";

// Figma 7. 12.: the pages under /operater, the operator's own bar.
const operatorPlaces = (t: Messages): readonly NavItem[] => [
  { href: "/operater/mjerila-pilota", label: t.shell.nav.pilotMetrics },
  { href: "/operater/dogadaji", label: t.shell.nav.systemEvents },
  { href: "/operater/dnevnik-operatera", label: t.shell.nav.operatorLog },
  { href: "/operater/sigurnosni-kljuc", label: t.shell.nav.securityKey },
  { href: "/operater/stanje-sustava", label: t.shell.nav.systemHealth },
  // DIZ-INFRA: the board of the servers' load.
  { href: "/operater/infrastruktura", label: t.shell.nav.infrastructure },
  { href: "/operater/aktivne-sesije", label: t.shell.nav.liveSessions },
  // MI-ALATI-WEB: the audited diagnostic and repair tools.
  { href: "/operater/alati", label: t.shell.nav.operatorTools },
  // MI-POSTAVKE: the network engineer's settings in one place.
  { href: "/operater/postavke", label: t.shell.nav.operatorSettings },
  // ARH-B2: only the application administrator may open it; `placesFor` hides it from the others.
  { href: "/operater/lektin-popravak", label: t.shell.nav.editorRepair },
  { href: "/operater/pravni-dodaci", label: t.shell.nav.legalAddendumProposals },
  { href: "/operater/upute", label: t.shell.nav.operatorGuide },
];

// The labels come from the catalogue of the interface language (D-70, WEB-1804); Croatian by default.
const nav = (t: Messages): Record<NavBar, readonly NavItem[]> => ({
  teacher: [
    // DAN-1082: three places. "Novi kolegij i zadatak" is an action, not a
    // place: it is the button on "Moji kolegiji" (TeacherCourses), not an item.
    { href: "/nastavnik/moji-kolegiji", label: t.shell.nav.courses },
    { href: "/nastavnik/brz-put", label: t.shell.nav.fastPath },
    // DAN-492 (N-16): the works the teacher mentors (DAN-477).
    { href: "/nastavnik/radovi-uz-mentora", label: t.shell.nav.mentoredWorks },
    // WEB-17 (A-9, owner 19. 11. 2026., #2028 c.6997707653): "Zbirni" joins
    // the teacher's navigation; N-17 shows its empty state until its read.
    { href: "/nastavnik/zbirni-pregled", label: t.shell.nav.summary },
    // NF-N-KAL-WEB: the teacher's deadlines, milestones and consultations by week and as a list.
    { href: "/nastavnik/kalendar", label: t.shell.nav.teacherCalendar },
  ],
  student: [
    { href: "/student/moji-zadaci", label: t.shell.nav.assignments },
    // FUN-MOJ-TJEDAN: the week by day, the deadlines and the student's own planned steps.
    { href: "/student/moj-tjedan", label: t.shell.nav.weekPlan },
    // DAN-344 (Archivum S02): the student's own courses, from the same read as /zadaci.
    { href: "/student/moji-kolegiji", label: t.shell.nav.courses },
    // DAN-309 (B2): the student's own works across courses, from app.student_workspace().
    { href: "/student/moji-radovi", label: t.shell.nav.works },
    { href: "/student/nastavi-pisati", label: t.shell.nav.workspace },
    // WEB-1404: the request for a mentor, for final-year students only (Daniel 3. 12.).
    { href: "/student/zahtjev-za-mentorstvo", label: t.shell.nav.mentorshipRequest, only: "mentorship" },
    // F4-V18-22-R01: screens that were reached only by typing the path.
    { href: "/student/upitnici", label: t.shell.nav.questionnaires, group: "more" },
    // DIZ-IZBORNIK-ULAZI: the coding material and its export together under "Kodiranje".
    { href: "/student/gradivo-za-kodiranje", label: t.shell.nav.codingMaterials, group: "more", section: t.shell.nav.codingSection },
    { href: "/student/izvoz-kodiranja", label: t.shell.nav.codingExport, group: "more", section: t.shell.nav.codingSection },
    { href: "/student/dnevnik-prakse", label: t.shell.nav.practiceJournal, group: "more" },
    // Daniel 4. 12.: the deadlines export of the home, also as a place of its own.
    { href: "/student/rokovi-u-kalendar", label: t.shell.nav.deadlinesCalendar, group: "more" },
    // WEB-LEKTA-ALATI: Lekta's tools of the reading (citation, bibliography, title page, statement, counter).
    { href: "/student/lektini-alati", label: t.shell.nav.lektaTools, group: "more" },
    // Daniel 5. 12.: the first-visit guide once more, until "Postavke profila" can hold it.
    { href: `/student/moji-zadaci?${GUIDE_AGAIN}=1`, label: t.shell.nav.guideAgain, group: "more" },
    // Daniel 3. 12.: enrolment mostly comes from ISVU, so the code form waits in "Ostalo".
    { href: "/student/upis-u-kolegij", label: t.shell.nav.enroll, group: "more" },
  ],
  // DAN-313 (A-01): the administrator's overview of their own institution.
  admin: [
    { href: "/ustanova/pregled", label: t.shell.nav.institution },
    // DAN-581 (A-02): the administrator confirms and revokes the teacher role.
    { href: "/ustanova/korisnici", label: t.shell.nav.users },
    // DAN-591 (A-03): the courses, teams and groups by academic year, read only.
    { href: "/ustanova/kolegiji", label: t.shell.nav.institutionCourses },
    // Figma 7. 12.: the institution's bar is flat, every place of the faculty is one item.
    // DAN-590 (A-04): the faculty rule versions, read only.
    { href: "/ustanova/pravila-fakulteta", label: t.shell.nav.facultyRules },
    // WEB-1301 (A-05): the data classes and the legal holds.
    { href: "/ustanova/cuvanje-podataka", label: t.shell.nav.dataRetention },
    // WEB-1302 (SRV-1308): the registry office's requests, started by the administrator.
    { href: "/ustanova/izvoz-podataka", label: t.shell.nav.studentDataExport },
    // F4-V18-22-R01 (V22-08): the ISVU connection, until now reached only by its path.
    { href: "/ustanova/isvu", label: t.shell.nav.isvu },
    { href: "/ustanova/postavke-fakulteta", label: t.shell.nav.facultySettings },
    { href: "/ustanova/predlozak-etapa", label: t.shell.nav.milestoneTemplate },
    { href: "/ustanova/pragovi-podrijetla", label: t.shell.nav.originThresholds },
    { href: "/ustanova/predlozak-rada", label: t.shell.nav.workTemplate },
    { href: "/ustanova/zavrsni-radovi", label: t.shell.nav.thesisOverview },
    // NF-O-STRANICE-PRAVA: the log of actions, the problem reports and the institution's mark serve the
    // faculty, so they moved here from the operator's pages (/operater/… forwards to them, src/routes.ts).
    { href: "/ustanova/dnevnik-radnji", label: t.shell.nav.actionLog, group: "more" },
    // ARH-E8 (D-199): the institution's own view of what the operator did on it (institution.operator-actions.get).
    { href: "/ustanova/radnje-operatera", label: t.shell.nav.operatorActions, group: "more" },
    { href: "/ustanova/prijave-problema", label: t.shell.nav.problemReports, group: "more" },
    { href: "/ustanova/znak-ustanove", label: t.shell.nav.institutionBranding, group: "more" },
    // QA-ADMIN-VIDI-OPERATER (10. 12.), narrowed by ARH-B2 (Daniel 21. 12.): the operator's places follow in "Ostalo",
    // and the app shows only those the server admits the administrator's account to (packages/app/src/routes.ts).
    ...operatorPlaces(t).map((item): NavItem => ({ ...item, group: "more" })),
  ],
  // Figma 7. 12.: the operator's own bar, only the pages under /operater (the log and the reports stay the faculty's).
  operator: operatorPlaces(t),
});

/**
 * The items of `role`; none without a role (signed out, or neither role). Labels in the language
 * of `t`. A place marked `only` shows when `options` allow it.
 */
export function navFor(role: NavBar | null, t: Messages = messagesHr, options: NavOptions = {}): readonly NavItem[] {
  if (role === null) return [];
  return nav(t)[role].filter((item) => item.only === undefined || options[item.only] === true);
}

export type AccountPlace = "own" | "signOut" | "none";

/**
 * What the shell's account place holds (#802 part B): the page's own control
 * when it brings one, else the sign-out for anyone with a scope (a signed-in
 * person, with or without a role read for the page), else nothing.
 */
export function accountPlace(scope: string | null, ownAccount: boolean): AccountPlace {
  if (ownAccount) return "own";
  return scope !== null ? "signOut" : "none";
}

/**
 * Whether the side bar offers "Prijavi problem" (Z-10, DAN-431): for every
 * signed-in person, also where the page brings its own account control (the
 * workspace's LocalLogout), so a student need not leave the editor to report.
 */
export function offersProblemReport(scope: string | null): boolean {
  return scope !== null;
}

/**
 * Where "Početna" and the brand lead (#802 part B, D-202 t. 2): each role's
 * own home, the general home without a role. A student's home is S01 on
 * /zadaci (D-180), never the workspace; a teacher, also as a mentor (D-204),
 * goes to /nastavnik. Like the role itself, it only points the
 * way; every page still checks the session on its own.
 */
export function homeHref(role: ShellRole | null): string {
  if (role === "teacher") return "/nastavnik/moji-kolegiji";
  if (role === "student") return "/student/moji-zadaci";
  if (role === "admin") return "/ustanova/pregled";
  return "/";
}

/**
 * "Kako Ductura radi" (DAN-431, J-02): one static page for every reader, so
 * the shell links it for everyone, with or without a role.
 */
export const HOW_IT_WORKS_HREF = "/kako-radi";

/**
 * A path of the app under `base`, the prefix the app is served under (/aplikacija
 * or /aplikacija, #2028 c.6993786629 §1): "/" is the base itself. An empty
 * base leaves the path as it is.
 */
export function appHref(base: string, path: string): string {
  if (base === "") return path;
  return path === "/" ? `${base}/` : `${base}${path}`;
}
