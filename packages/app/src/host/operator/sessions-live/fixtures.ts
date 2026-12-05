// WEB-OP-SESIJE-UZIVO: invented answers for the tests; no real person, account or institution.
import type { LiveRole, LiveSession, LiveSessionsData } from "./read";

export const INSTITUTION_A = "00000000-0000-4000-8000-00000000000a";
export const INSTITUTION_B = "00000000-0000-4000-8000-00000000000b";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export function session(n: number, role: LiveRole, institutionId = INSTITUTION_A): LiveSession {
  return { sessionId: uuid(100 + n), issuedAt: "2026-12-05T08:00:00.000Z", lastSeenAt: "2026-12-05T09:30:00.000Z", userId: uuid(500 + n), role, institutionId };
}

/** An answer whose counts follow its sessions, as the server writes it (every role, in its order). */
export function answer(sessions: readonly LiveSession[], over: Partial<LiveSessionsData> = {}): LiveSessionsData {
  const roles: LiveRole[] = ["institution_admin", "network_engineer", "mentor", "teacher", "student", "none"];
  const perInstitution = new Map<string, number>();
  for (const s of sessions) perInstitution.set(s.institutionId, (perInstitution.get(s.institutionId) ?? 0) + 1);
  return {
    asOf: "2026-12-05T09:31:00.000Z",
    total: sessions.length,
    byRole: roles.map((role) => ({ role, sessions: sessions.filter((s) => s.role === role).length })),
    byInstitution: [...perInstitution].sort(([a], [b]) => a.localeCompare(b)).map(([institutionId, count]) => ({ institutionId, sessions: count })),
    sessions: [...sessions],
    next: null,
    ...over,
  };
}
