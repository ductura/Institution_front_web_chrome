import { healthMessages as t } from "./messages.hr";
import type { SystemHealth } from "./read";
import { WEB_VERSION } from "./versions";

/** Daniel 9. 12.: "ok" is shown light blue, "bad" red, with a mark and the word; a fact with no tone stays plain. */
export type HealthTone = "ok" | "bad";
export type HealthRow = { readonly id: string; readonly label: string; readonly value: string; readonly tone?: HealthTone };

type State = keyof typeof t.states;

function stateTone(state: State): HealthTone | undefined {
  if (state === "ok") return "ok";
  return state === "nije_konfigurirano" ? undefined : "bad";
}

function stateRow(id: string, label: string, state: State | undefined): HealthRow {
  if (state === undefined) return { id, label, value: t.notReported };
  const tone = stateTone(state);
  return tone === undefined ? { id, label, value: t.states[state] } : { id, label, value: t.states[state], tone };
}

/** One row per fact the server reports; a fact it does not report says so, it is never filled in. */
export function healthRows(data: SystemHealth): HealthRow[] {
  const { health, ready } = data;
  const rows: HealthRow[] = [
    { id: "alive", label: t.alive, value: t.states.ok, tone: "ok" },
    stateRow("database", t.database, health.state),
    { id: "apiVersion", label: t.apiVersion, value: health.apiVersion ?? t.notReported },
    { id: "serverVersion", label: t.serverVersion, value: health.serverVersion ?? t.notReported },
    { id: "webVersion", label: t.webVersion, value: WEB_VERSION },
    { id: "minClientVersion", label: t.minClientVersion, value: health.minClientVersion ?? t.notReported },
  ];
  for (const key of ["database", "storage", "signing", "queue"] as const) {
    rows.push(stateRow(`ready-${key}`, t.capabilities[key], ready?.capabilities[key]));
  }
  return rows;
}

/** True when any reported part is not "ok", so the page can lead with the problem. */
export function isDegraded(data: SystemHealth): boolean {
  if (data.notReady !== null || data.health.state === "degraded") return true;
  return Object.values(data.ready?.capabilities ?? {}).some((state) => state !== "ok");
}
