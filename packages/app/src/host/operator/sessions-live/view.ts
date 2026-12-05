import { liveSessionsMessages as t } from "./messages.hr";
import type { LiveRole, LiveSession, LiveSessionsData, Scope } from "./read";

/** The server's order of roles (one role per session, so the counts add up to the total). */
export const ROLES: readonly LiveRole[] = ["institution_admin", "network_engineer", "mentor", "teacher", "student", "none"];
export const ALL = "all";

export type RoleCount = { readonly role: LiveRole; readonly label: string; readonly sessions: number };
export type Filter = { readonly role: LiveRole | typeof ALL; readonly institution: string };
export type InstitutionChoice = { readonly locked: boolean; readonly value: string; readonly options: readonly { value: string; label: string }[] };

/** Every role in the server's order with its count of the whole scope (not of the loaded page); a missing role is 0. */
export function roleCounts(data: LiveSessionsData): RoleCount[] {
  return ROLES.map((role) => ({
    role,
    label: t.roles[role],
    sessions: data.byRole.filter((entry) => entry.role === role).reduce((sum, entry) => sum + entry.sessions, 0),
  }));
}

/**
 * The institution filter. The operator chooses among the institutions with a live session. The
 * administrator's is locked to their own institution: the server answers for no other, and the page
 * offers no other choice whatever it holds.
 */
export function institutionChoice(scope: Scope, data: LiveSessionsData, wanted: string): InstitutionChoice {
  if (scope === "institution") return { locked: true, value: ALL, options: [{ value: ALL, label: t.ownInstitution }] };
  const options = [
    { value: ALL, label: t.allInstitutions },
    ...data.byInstitution.map((entry) => ({ value: entry.institutionId, label: t.institutionOption.replace("{id}", entry.institutionId).replace("{count}", String(entry.sessions)) })),
  ];
  return { locked: false, value: options.some((option) => option.value === wanted) ? wanted : ALL, options };
}

/** The filter the rows are read with: for the administrator the institution is never a choice of the page. */
export function effectiveFilter(scope: Scope, filter: Filter): Filter {
  return scope === "institution" ? { role: filter.role, institution: ALL } : filter;
}

/** The loaded sessions of the role and the institution chosen. */
export function visibleSessions(sessions: readonly LiveSession[], filter: Filter): LiveSession[] {
  return sessions.filter((session) => (filter.role === ALL || session.role === filter.role) && (filter.institution === ALL || session.institutionId === filter.institution));
}

/** The empty-table text: a cut list may hold matching sessions beyond the loaded rows (by the server's counts). */
export function noMatchText(data: LiveSessionsData): string {
  return data.next === null ? t.noMatch : t.noMatchTruncated;
}

/** What the live region says: only a total other than the one said before (nothing on the first read). */
export function announcement(previous: number | null, total: number): string | null {
  return previous === null || previous === total ? null : t.announce.replace("{count}", String(total));
}
