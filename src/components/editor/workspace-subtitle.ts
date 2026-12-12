import { formatDateTimeHr } from "../../lib/i18n/hr";
import { messagesHr as t } from "../../lib/i18n/messages.hr";

import type { EditorWorkRead } from "./EditorPage.read";

const KINDS: Readonly<Record<string, string>> = t.teacher.assignment.workTypes;

/** The Croatian name of the work kind, or undefined when the read gives none or the kind has no name. */
export function workKindLabel(workType: string | undefined): string | undefined {
  return workType === undefined ? undefined : KINDS[workType];
}

/**
 * Design alignment 27. 11. 2026. (S-07, text 2): the line under the workspace's title,
 * "{kolegij}, {vrsta}, rok {rok}", e.g. "Uvod u znanstveno pisanje, Esej, rok
 * 30. studenoga 2026. u 23:59". Parts joined by a comma, never a dot. A kind the read
 * does not give, or does not name, is left out, and so is a deadline that cannot be read:
 * the raw value is never shown. The extended deadline, when there is one, is the one shown.
 */
/** ED-TRAKA-GORE: the course and the kind only ("Uvod u znanstveno pisanje, Esej"); the deadline stands on its own line. */
export function workspaceContext(read: Extract<EditorWorkRead, { kind: "ready" }>): string {
  return [read.course, workKindLabel(read.workType)].filter((part): part is string => part !== undefined && part !== "").join(", ");
}

/** ED-TRAKA-GORE: the deadline the bar shows (the extended one when there is one), as the read gives it. */
export function workspaceDueAt(read: Extract<EditorWorkRead, { kind: "ready" }>): string {
  return read.extendedDueAt ?? read.dueAt;
}

export function workspaceSubtitle(read: Extract<EditorWorkRead, { kind: "ready" }>): string {
  const kind = workKindLabel(read.workType);
  const iso = read.extendedDueAt ?? read.dueAt;
  const due = formatDateTimeHr(iso);
  return [read.course, kind, due === iso ? undefined : t.workspace.subtitleDue.replace("{time}", due)]
    .filter((part): part is string => part !== undefined && part !== "")
    .join(", ");
}
