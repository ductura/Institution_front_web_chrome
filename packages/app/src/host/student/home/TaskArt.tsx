import { RailArt } from "@ductura/ui";

import type { TaskRow } from "./model";

/**
 * The sign of a task row (Daniel 4. 12.): the rail's own two-tone drawings, the same as the rail and the
 * notifications, so a task reads at the same level. Each kind its own place; a passed deadline the calendar.
 */
type Sign = TaskRow["kind"] | "late";

const NAME = {
  rad: "works",
  zadatak: "layers",
  obavijest: "questionnaire",
  predano: "submitted",
  late: "calendar",
} as const satisfies Record<Sign, string>;

/** The row's sign: what the task is, or that its deadline has passed. */
export function TaskArt({ kind, late, className }: { kind: TaskRow["kind"]; late: boolean; className?: string | undefined }) {
  const sign: Sign = late ? "late" : kind;
  return <RailArt name={NAME[sign]} className={className} />;
}
