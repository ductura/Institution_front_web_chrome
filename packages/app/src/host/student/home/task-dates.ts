import { useEffect, useMemo, useState } from "react";
import { zagrebEpochMs } from "../../../../../../src/lib/i18n/zagreb";
import type { TaskRow } from "./model";
import { usePrivateDates } from "./PersonalPlan";
import { planSnapshot, subscribePlan, type PlanSnapshot } from "./plan-store";
import { zagrebDayOf } from "./week";

type Event = { row: TaskRow; label: string; key: string };

/** Both calendars read the same plans as the task cards. Local dates never enter a server write. */
export function useTaskDates(rows: readonly TaskRow[], now: number) {
  const ids = useMemo(() => rows.filter(row => row.kind === "zadatak" || row.kind === "rad").map(row => row.id), [rows]);
  const privateDates = usePrivateDates(rows.filter(row => row.kind !== "predano").map(row => row.id));
  const [plans, setPlans] = useState<ReadonlyMap<string, PlanSnapshot>>(new Map());
  useEffect(() => {
    const update = () => setPlans(new Map(ids.map(id => [id, planSnapshot(id)] as const)));
    const stops = ids.map(id => subscribePlan(id, update));
    update();
    return () => { for (const stop of stops) stop(); };
  }, [ids]);

  const events = new Map<string, Event[]>();
  let next = Infinity;
  function add(row: TaskRow, at: number | null, kind: string, label: string) {
    if (at === null || !Number.isFinite(at)) return;
    const day = zagrebDayOf(at);
    if (!day) return;
    const list = events.get(day) ?? [];
    list.push({ row, label: label + ", " + row.title, key: row.id + ":" + kind });
    events.set(day, list);
    if (at >= now && at < next) next = at;
  }
  for (const row of rows) {
    add(row, Date.parse(row.dueAt), "official", row.revision ? "Dorada" : "Službeni rok");
    const dates = privateDates.get(row.id);
    if (dates?.deadline) add(row, zagrebEpochMs(dates.deadline), "personal", "Moj rok");
    if (dates?.remind) add(row, zagrebEpochMs(dates.remind), "remind", "Podsjetnik");
    for (const step of plans.get(row.id)?.steps ?? []) {
      if (step.day && !step.done) add(row, Date.parse(step.day + "T12:00:00Z"), "step-" + step.id, "Planirani korak, " + step.text);
    }
  }
  return { events, nearest: Number.isFinite(next) ? zagrebDayOf(next) : null };
}
