// NAZ-ULOGE-ADRESE (Ductus#2071, Daniel 11. 12.: "Da, želim apsolutno sve"): the addresses the browser shows name the
// role and the page (/student/moji-kolegiji). This table is the one source of every old address and its new one: the
// permanent redirects of next.config.ts (308), the host's own forwarding (routes.ts resolve) and its links of old form
// (internalRoute) all read it. A segment in brackets is any one segment and is carried over. The server's API paths
// are not addresses of the app and are never touched here. No imports: next.config.ts reads this file.

/** The role spaces of the app: each role's pages live under its own prefix (the operator's under /operater). */
export const STUDENT_SPACE = "/student";
export const TEACHER_SPACE = "/nastavnik";
export const ADMIN_SPACE = "/ustanova";

/** Each role's home: the first page of its bar. */
export const STUDENT_HOME = "/student/moji-zadaci";
export const TEACHER_HOME = "/nastavnik/moji-kolegiji";
export const ADMIN_HOME = "/ustanova/pregled";

export type AddressMove = { readonly from: string; readonly to: string };

/**
 * Old address → new address, for every page that moved. Each old address is one role's alone, so its redirect does
 * not depend on who asks and may be permanent; the role's own access still holds on the new address (routes.ts).
 * The bare role prefixes ("/nastavnik", "/ustanova") were the homes; they lead to the homes' new addresses.
 */
export const ADDRESS_MOVES: readonly AddressMove[] = [
  // The student: everything under /student, named as the page. The bare prefix, like the others, leads home.
  { from: STUDENT_SPACE, to: STUDENT_HOME },
  { from: "/zadaci", to: STUDENT_HOME },
  { from: "/zadaci/kolegiji", to: "/student/moji-kolegiji" },
  { from: "/zadaci/kolegiji/[courseId]", to: "/student/moji-kolegiji/[courseId]" },
  { from: "/zadaci/radovi", to: "/student/moji-radovi" },
  { from: "/zadaci/mentorstvo", to: "/student/zahtjev-za-mentorstvo" },
  { from: "/zadaci/upitnici", to: "/student/upitnici" },
  { from: "/zadaci/gradivo-kodiranja", to: "/student/gradivo-za-kodiranje" },
  { from: "/zadaci/kodiranje", to: "/student/kodiranje" },
  { from: "/zadaci/kodiranje-izvoz", to: "/student/izvoz-kodiranja" },
  { from: "/zadaci/dnevnik-prakse", to: "/student/dnevnik-prakse" },
  { from: "/zadaci/rokovi-kalendar", to: "/student/rokovi-u-kalendar" },
  { from: "/upis", to: "/student/upis-u-kolegij" },
  { from: "/upis/kolegij/[courseId]", to: "/student/upis-u-kolegij/[courseId]" },
  { from: "/zadatak/[id]/tim", to: "/student/zadatak/[id]/moj-tim" },
  { from: "/zadatak/[id]/recenzija", to: "/student/zadatak/[id]/recenzija-radova" },
  { from: "/zadatak/[id]/recenzija/primljene", to: "/student/zadatak/[id]/recenzija-radova/primljene" },
  { from: "/zadatak/[id]/recenzija/rad/[taskId]", to: "/student/zadatak/[id]/recenzija-radova/rad/[taskId]" },
  { from: "/rad", to: "/student/nastavi-pisati" },
  { from: "/rad/[assignmentId]", to: "/student/radni-prostor/[assignmentId]" },
  { from: "/rad/[assignmentId]/predaja", to: "/student/radni-prostor/[assignmentId]/predaja" },
  { from: "/rad/[assignmentId]/predaja/izjava", to: "/student/radni-prostor/[assignmentId]/predaja/izjava" },
  { from: "/rad/[assignmentId]/predaja/pregled", to: "/student/radni-prostor/[assignmentId]/predaja/pregled" },
  { from: "/rad/[assignmentId]/predaja/slanje", to: "/student/radni-prostor/[assignmentId]/predaja/slanje" },
  { from: "/rad/[assignmentId]/predaja/potvrda", to: "/student/radni-prostor/[assignmentId]/predaja/potvrda" },
  { from: "/rad/[assignmentId]/dnevnik-pristupa", to: "/student/radni-prostor/[assignmentId]/dnevnik-pristupa" },
  { from: "/rad/[assignmentId]/reprodukcija", to: "/student/radni-prostor/[assignmentId]/reprodukcija" },
  { from: "/rad/[assignmentId]/nastavnik", to: "/student/radni-prostor/[assignmentId]/kako-vidi-nastavnik" },
  { from: "/rad/[assignmentId]/podrijetlo", to: "/student/radni-prostor/[assignmentId]/podrijetlo-teksta" },
  { from: "/rad/[assignmentId]/razgovor", to: "/student/radni-prostor/[assignmentId]/razgovor-o-radu" },
  // The teacher: already under /nastavnik; the pages whose address did not say their name.
  { from: "/nastavnik", to: TEACHER_HOME },
  { from: "/nastavnik/kolegiji", to: "/nastavnik/kolegiji-i-kodovi" },
  { from: "/nastavnik/kolegiji/[courseId]", to: "/nastavnik/moji-kolegiji/[courseId]" },
  { from: "/nastavnik/kolegiji/[courseId]/studenti", to: "/nastavnik/moji-kolegiji/[courseId]/popis-studenata" },
  { from: "/nastavnik/kolegiji/[courseId]/grupe/[grupa]", to: "/nastavnik/moji-kolegiji/[courseId]/grupe/[grupa]" },
  { from: "/nastavnik/kolegiji/[courseId]/zbirno", to: "/nastavnik/moji-kolegiji/[courseId]/zbirni-pregled" },
  { from: "/nastavnik/kolegiji/[courseId]/prijenos", to: "/nastavnik/moji-kolegiji/[courseId]/prijenos-zadataka" },
  { from: "/nastavnik/kolegiji/[courseId]/kako-se-polaze", to: "/nastavnik/moji-kolegiji/[courseId]/kako-se-polaze" },
  { from: "/nastavnik/kolegiji/[courseId]/isvu-ocjene", to: "/nastavnik/moji-kolegiji/[courseId]/izvoz-ocjena-u-isvu" },
  { from: "/nastavnik/mentorstva", to: "/nastavnik/radovi-uz-mentora" },
  { from: "/nastavnik/mentorstva/dnevnik-prakse", to: "/nastavnik/radovi-uz-mentora/dnevnik-prakse" },
  { from: "/nastavnik/zbirni", to: "/nastavnik/zbirni-pregled" },
  // The faculty's administrator: already under /ustanova; the home and the pages whose address did not say their name.
  { from: "/ustanova", to: ADMIN_HOME },
  { from: "/ustanova/pravila", to: "/ustanova/pravila-fakulteta" },
  { from: "/ustanova/cuvanje", to: "/ustanova/cuvanje-podataka" },
  { from: "/ustanova/postavke", to: "/ustanova/postavke-fakulteta" },
  { from: "/ustanova/postavke/asistent", to: "/ustanova/postavke-fakulteta/asistent" },
  { from: "/ustanova/etape", to: "/ustanova/predlozak-etapa" },
  { from: "/ustanova/pragovi", to: "/ustanova/pragovi-podrijetla" },
  { from: "/ustanova/otvaranja-kolegija", to: "/ustanova/otvoreni-kolegiji" },
  // The faculty's address of a home (WEB-FAKULTET): the area names the role and the home.
  { from: "/fakultet/[institution]/zadaci", to: `/fakultet/[institution]${STUDENT_HOME}` },
  { from: "/fakultet/[institution]/nastavnik", to: `/fakultet/[institution]${TEACHER_HOME}` },
];

export type SpaceRole = "student" | "teacher";

/**
 * Old addresses two roles opened: their new address is the asking role's own, so they are forwarded by the host
 * once the session is read, never by a permanent redirect (a cached one would send the other role astray).
 */
export const SHARED_MOVES: readonly { readonly from: string; readonly to: Readonly<Record<SpaceRole, string>> }[] = [
  { from: "/zadatak/[id]", to: { student: "/student/zadatak/[id]", teacher: "/nastavnik/zadatak/[id]" } },
  { from: "/analiza", to: { student: "/student/statisticka-analiza", teacher: "/nastavnik/statisticka-analiza" } },
];

const isParam = (segment: string): boolean => /^\[\w+\]$/.test(segment);

/** The concrete segments for a pattern's brackets, or null when the route is not that pattern. */
function bind(pattern: string, route: string): Map<string, string> | null {
  const want = pattern.split("/");
  const have = route.split("/");
  if (want.length !== have.length) return null;
  const bound = new Map<string, string>();
  for (const [i, w] of want.entries()) {
    const h = have[i] ?? "";
    if (isParam(w)) {
      if (h === "") return null;
      bound.set(w, h);
    } else if (w !== h) return null;
  }
  return bound;
}

const fill = (pattern: string, bound: Map<string, string>): string =>
  pattern.split("/").map((s) => bound.get(s) ?? s).join("/");

/** The new address of an old one (a route, without base and query), else null. Own entries only. */
export function movedAddress(route: string): string | null {
  for (const move of ADDRESS_MOVES) {
    const bound = bind(move.from, route);
    if (bound !== null) return fill(move.to, bound);
  }
  return null;
}

/** The new address of an old address two roles opened, for the asking role; null when it is none or the role has none. */
export function sharedMovedAddress(route: string, role: string | null): string | null {
  for (const move of SHARED_MOVES) {
    const bound = bind(move.from, route);
    if (bound === null) continue;
    return role === "student" || role === "teacher" ? fill(move.to[role], bound) : null;
  }
  return null;
}

/** Whether a route is an old address of any kind. */
export function isOldAddress(route: string): boolean {
  return movedAddress(route) !== null || SHARED_MOVES.some((move) => bind(move.from, route) !== null);
}

export interface AddressRedirect {
  source: string;
  destination: string;
  permanent: true;
}

/**
 * The permanent redirects (308, the method kept) of every old address of one role, for next.config.ts. Next matches
 * under the basePath and carries the query over. The source's brackets become Next's named parameters.
 */
export function addressRedirects(): AddressRedirect[] {
  const named = (pattern: string) => pattern.replace(/\[(\w+)\]/g, ":$1");
  return ADDRESS_MOVES.map((move) => ({ source: named(move.from), destination: named(move.to), permanent: true }));
}
