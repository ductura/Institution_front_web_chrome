import type { AlarmsData, Alarm, Incident, JournalEntry } from "./read";

const time = (iso: string) => Date.parse(iso);

/** Open alarms first, the ones nobody acknowledged before the acknowledged, newest first; resolved alarms after them. */
export function sortAlarms(alarms: readonly Alarm[]): { open: Alarm[]; resolved: Alarm[] } {
  const newest = (a: Alarm, b: Alarm) => time(b.lastRaisedAt) - time(a.lastRaisedAt);
  const open = alarms.filter((a) => a.resolvedAt === null).sort((a, b) => Number(a.acknowledgedAt !== null) - Number(b.acknowledgedAt !== null) || newest(a, b));
  const resolved = alarms.filter((a) => a.resolvedAt !== null).sort(newest);
  return { open, resolved };
}

/** The incident of an alarm that is not resolved yet, else null. */
export function openIncidentOf(alarmId: string, incidents: readonly Incident[]): Incident | null {
  return incidents.find((i) => i.alarmId === alarmId && i.state !== "resolved") ?? null;
}

/** Unresolved incidents first, then by the last change, newest first. */
export function sortIncidents(incidents: readonly Incident[]): Incident[] {
  return [...incidents].sort((a, b) => Number(a.state === "resolved") - Number(b.state === "resolved") || time(b.updatedAt) - time(a.updatedAt));
}

/** The journal entries of one incident, newest first. */
export function journalOf(incidentId: string, journal: readonly JournalEntry[]): JournalEntry[] {
  return journal.filter((e) => e.incidentId === incidentId).sort((a, b) => time(b.at) - time(a.at));
}

export const isEmpty = (data: AlarmsData) => data.alarms.length === 0 && data.incidents.length === 0;

export type FormProblem = "noteRequired" | "noteTooLong" | "messageTooLong" | null;
/** The server's own limits (note 1..2000, message 0..500 once trimmed); the server still decides. */
export function checkForm(note: string, publicMessage: string): FormProblem {
  const n = note.trim();
  if (n === "") return "noteRequired";
  if (n.length > 2000) return "noteTooLong";
  return publicMessage.trim().length > 500 ? "messageTooLong" : null;
}
