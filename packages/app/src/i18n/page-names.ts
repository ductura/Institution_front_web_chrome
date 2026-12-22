// NAZ-ULOGE-NASLOVI (Ductus#2071 c.7624589146): the one source of what each page is called for each role. A page's
// shared name is its label in routes.ts; the table below names it differently for a role where the shared name is
// not exact. The tab title, the shell's page name and the navigation's current item all read it through navLabel
// (shell.ts); the text is in messages.hr.ts / messages.en.ts, never here. Addresses are not touched (NAZ-ULOGE-ADRESE).
import { PAGES, type Page } from "../routes";
import type { Catalogues } from "./catalogue";
import { shellMessagesFor } from "../host/teacher/shell/messages";
import { navLabel } from "./shell";

/** The roles a page is named for: the three shell roles and the operator's own bar. */
export type PageActor = "student" | "teacher" | "admin" | "operator";
export const PAGE_ACTORS: readonly PageActor[] = ["student", "teacher", "admin", "operator"];

type Name = (c: Catalogues) => string;

/** Role-specific names by route; every route not listed is named by its shared label for every role. */
export const ROLE_NAMES: Readonly<Record<string, Partial<Record<PageActor, Name>>>> = {
  "/student/moji-kolegiji/[courseId]": { student: (c) => c.app.pages.myCourse },
  "/student/upis-u-kolegij/[courseId]": { student: (c) => c.app.pages.enrolChosenCourse },
  "/student/radni-prostor/[assignmentId]/predaja/slanje": { student: (c) => c.app.pages.sendingWork },
};

/** The name a route has for a role, or null when it has no name of its own for that role. */
export function roleName(path: string, actor: string | null, c: Catalogues): string | null {
  if (actor === null || !Object.hasOwn(ROLE_NAMES, path)) return null;
  const name = ROLE_NAMES[path]?.[actor as PageActor];
  return name === undefined ? null : name(c);
}

/** The roles that open a page: its account kinds' roles, its shell roles, or everyone when it is public or open to all signed in. */
export function actorsOf(page: Page): readonly PageActor[] {
  if (page.accounts !== undefined) return page.accounts.includes("institution_admin") ? PAGE_ACTORS.filter((a) => a === "operator" || a === "admin") : ["operator"];
  return page.public === true || page.roles.length === 0 ? PAGE_ACTORS : page.roles;
}

/** Every page with the name each role that opens it sees: the list of routes and Croatian names by role. */
export function pageNameTable(c: Catalogues): readonly { readonly path: string; readonly actor: PageActor; readonly name: string }[] {
  return PAGES.flatMap((page) => actorsOf(page).map((actor) => ({ path: page.path, actor, name: navLabel(page, actor, { ...c, t: shellMessagesFor(c.t, actor === "operator" ? null : actor) }) })));
}
