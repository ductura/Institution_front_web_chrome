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

export type SessionTile = { readonly id: string; readonly title: string; readonly value: number; readonly detail?: string };

const percent = new Intl.NumberFormat("hr-HR", { style: "percent", maximumFractionDigits: 0 });
const count = (data: LiveSessionsData, role: LiveRole) => roleCounts(data).find((entry) => entry.role === role)?.sessions ?? 0;
const shareOf = (part: number, total: number) => (total > 0 ? t.share.replace("{share}", percent.format(part / total)) : undefined);

/**
 * OP-EKRAN-SESIJE: the headline row. The whole scope, then the three roles a faculty has most of; the
 * rest (mentor, network engineer, no role) stand in the bars under it, so every session is counted once.
 */
export function sessionTiles(scope: Scope, data: LiveSessionsData): SessionTile[] {
  const institutions = data.byInstitution.length;
  const tile = (role: LiveRole, title: string): SessionTile => {
    const value = count(data, role);
    const detail = shareOf(value, data.total);
    return detail === undefined ? { id: role, title, value } : { id: role, title, value, detail };
  };
  return [
    scope === "all" && institutions > 0
      ? { id: "total", title: t.total, value: data.total, detail: t.institutions.replace("{count}", String(institutions)) }
      : { id: "total", title: t.total, value: data.total },
    tile("student", t.tiles.student),
    tile("teacher", t.tiles.teacher),
    tile("institution_admin", t.tiles.institution_admin),
  ];
}

/** The bars by role, every role in the server's order, with the short names that fit under a bar. */
export function roleBars(data: LiveSessionsData): { id: string; label: string; value: number }[] {
  return roleCounts(data).map((entry) => ({ id: entry.role, label: t.barLabels[entry.role], value: entry.sessions }));
}

/** The capsule's choices: all, then only the roles with a live session (and the one chosen, should it have none now). */
export function roleChoices(data: LiveSessionsData, chosen: LiveRole | typeof ALL): { value: string; label: string }[] {
  const present = roleCounts(data).filter((entry) => entry.sessions > 0 || entry.role === chosen);
  return [{ value: ALL, label: t.allRoles }, ...present.map((entry) => ({ value: entry.role, label: t.barLabels[entry.role] }))];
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
    ...data.byInstitution.map((entry, index) => ({ value: entry.institutionId, label: t.institutionOption.replace("{n}", String(index + 1)).replace("{count}", String(entry.sessions)) })),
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

export type SessionRow = {
  readonly key: string; readonly n: number; readonly role: LiveRole; readonly institution: string;
  readonly issuedAt: string; readonly lastSeenAt: string; readonly duration: string;
};

/** "1 h 30 min" / "12 min" / "manje od minute" from the two instants; never negative. */
export function durationText(from: string, to: string): string {
  const minutes = Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60000));
  if (minutes < 1) return t.lessThanMinute;
  const hours = Math.floor(minutes / 60);
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes % 60} min`;
}

/** Rows without internal ids: a running number and the institution's number among those with a live session. */
export function sessionRows(sessions: readonly LiveSession[], data: LiveSessionsData): SessionRow[] {
  const order = new Map(data.byInstitution.map((entry, index) => [entry.institutionId, index + 1]));
  return sessions.map((s, index) => ({
    key: s.sessionId, n: index + 1, role: s.role,
    institution: t.institutionName.replace("{n}", String(order.get(s.institutionId) ?? "?")),
    issuedAt: s.issuedAt, lastSeenAt: s.lastSeenAt, duration: durationText(s.issuedAt, s.lastSeenAt),
  }));
}