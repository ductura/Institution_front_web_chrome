// POST-WEB-ZADANI-PRIKAZI-LOGIKA: where the shell leads a person right after sign-in (key view.start_page).
// Logic only. The choice is the person's own; the pages offered are only those the role may open (PAGES),
// and a value the interface does not know, or a page the role cannot open, falls back to the role's home.
import { PAGES, pathMatches, signedInHome } from "../../routes";
import type { ShellRole } from "../../../../../src/components/shell/nav.ts";

export const START_PAGE_KEY = "view.start_page";
export const START_PAGE_DEFAULT = "pocetna";
/** The closed list of the server's catalogue (POST-SRV-ZADANI-PRIKAZI-KLJUCEVI). */
export const START_PAGE_VALUES = ["pocetna", "radovi", "obavijesti", "kalendar", "poruke"] as const;
export type StartPage = (typeof START_PAGE_VALUES)[number];

/** The page each choice means, per role. A choice with no entry for a role does not exist for it (no page, no choice). */
const TARGETS: Readonly<Record<Exclude<StartPage, "pocetna">, Partial<Record<ShellRole, string>>>> = {
  radovi: { student: "/student/moji-radovi", teacher: "/nastavnik/radovi-uz-mentora" },
  kalendar: { student: "/student/moj-tjedan", teacher: "/nastavnik/kalendar" },
  // Notifications are a panel of the shell and messages have no page yet: nothing to lead to, so no entry.
  obavijesti: {},
  poruke: {},
};

export function isStartPage(value: unknown): value is StartPage {
  return typeof value === "string" && (START_PAGE_VALUES as readonly string[]).includes(value);
}

/** Whether the role may open the route: a page of PAGES that names the role (or every role) and matches the path. */
function opens(role: ShellRole, path: string): boolean {
  return PAGES.some((page) => pathMatches(page.path, path) && page.public !== true && (page.roles.length === 0 || page.roles.includes(role)));
}

/** The choices to offer this role: the home, and every other one whose page the role may open. */
export function startPagesFor(role: ShellRole | null): readonly StartPage[] {
  if (role === null) return [];
  return START_PAGE_VALUES.filter((value) => {
    if (value === "pocetna") return true;
    const path = TARGETS[value][role];
    return path !== undefined && opens(role, path);
  });
}

/** The choice to hold for this role: the value if the role may use it, else the default. */
export function effectiveStartPage(value: unknown, role: ShellRole | null): StartPage {
  return isStartPage(value) && startPagesFor(role).includes(value) ? value : START_PAGE_DEFAULT;
}

/** The route a choice leads to for the role, with the faculty prefix the role's home carries. */
export function startRoute(value: unknown, role: ShellRole | null, institutionSlug: string | null): string {
  const home = signedInHome(role, institutionSlug);
  const choice = effectiveStartPage(value, role);
  if (role === null || choice === START_PAGE_DEFAULT) return home;
  const path = TARGETS[choice as Exclude<StartPage, "pocetna">][role];
  if (path === undefined) return home;
  return institutionSlug !== null && (role === "student" || role === "teacher") ? `/fakultet/${institutionSlug}${path}` : path;
}

/**
 * Where to lead right after sign-in, or null to stay. Only a person who came to the plain entry ("/") is led; a
 * direct link (a notification, a bookmark, a shared address) always has priority and is never replaced.
 */
export function startRedirect(entry: { route: string; role: ShellRole | null; institutionSlug: string | null; value: unknown }): string | null {
  if (entry.route !== "/" || entry.role === null) return null;
  const to = startRoute(entry.value, entry.role, entry.institutionSlug);
  return to === signedInHome(entry.role, entry.institutionSlug) ? null : to;
}
