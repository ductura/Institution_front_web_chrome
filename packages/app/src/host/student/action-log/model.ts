// KONZ-STUDENT-WEB: pure rules of "Tko je gledao moj rad". Rows of student.action-log.get, newest first,
// one per `seq`. Nothing is counted, summed or ranked; a reader without a name is shown by role alone.
import type { ApiResult } from "@/client/api";
import { actionLogText as t } from "./messages.hr";

type Answer = Extract<ApiResult<"student.action-log.get">, { ok: true }>["body"];
export type ActionLogEntry = Answer["entries"][number];

/** Actions that are the student's own sign-in and session life: shown as "Vi" when the student acted. */
const OWN_LIFE: ReadonlySet<ActionLogEntry["action"]> = new Set(["login_succeeded", "logout", "session_created", "session_expired", "session_revoked"]);

export type ActionRow = {
  readonly seq: number;
  readonly at: string;
  readonly action: string;
  readonly actor: string;
};

export function actorOf(entry: ActionLogEntry): string {
  if (entry.actorKind === "system") return entry.systemJob === null ? t.system : `${t.system}: ${t.systemJobs[entry.systemJob]}`;
  const role = entry.actorRole === null ? null : t.roles[entry.actorRole];
  const name = entry.actorName === null ? "" : `${entry.actorName.givenName} ${entry.actorName.familyName}`.trim();
  if (name !== "") return role === null ? name : t.withRole(name, role);
  if (entry.actorRole === "student" && OWN_LIFE.has(entry.action)) return t.you;
  return role ?? t.unknownActor;
}

/** Newest first; a repeated `seq` (a page read twice) is shown once. */
export function rowsOf(entries: readonly ActionLogEntry[]): ActionRow[] {
  const unique = new Map<number, ActionLogEntry>();
  for (const e of entries) if (!unique.has(e.seq)) unique.set(e.seq, e);
  return [...unique.values()]
    .sort((a, b) => b.at.localeCompare(a.at) || b.seq - a.seq)
    .map((e) => ({ seq: e.seq, at: e.at, action: t.actions[e.action], actor: actorOf(e) }));
}

/** The window of one read: the last 30 days up to now, in the contract's UTC form. */
export const WINDOW_DAYS = 30;
export function windowOf(now: Date): { from: string; to: string } {
  return { from: new Date(now.getTime() - WINDOW_DAYS * 86_400_000).toISOString(), to: now.toISOString() };
}
