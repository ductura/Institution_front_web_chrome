import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import type { ListRead } from "../../shared/actions/action-list";
import { sendWithKey } from "../../shared/actions/request-key";
import { settleWrite } from "../../shared/actions/write-outcome";

const ALARMS = "ops.alarms.get";
const INCIDENTS = "ops.incidents.get";
const ACKNOWLEDGE = "ops.alarm-acknowledgments.post";
const OPEN_INCIDENT = "ops.incidents.post";
const UPDATE_INCIDENT = "ops.incident-updates.post";
const NONE = { params: undefined, query: undefined } as const;

export type Alarm = Extract<ApiResult<typeof ALARMS>, { ok: true }>["body"]["alarms"][number];
type IncidentsBody = Extract<ApiResult<typeof INCIDENTS>, { ok: true }>["body"];
export type Incident = IncidentsBody["incidents"][number];
export type JournalEntry = IncidentsBody["journal"][number];
export type IncidentState = Incident["state"];
export type OpenState = Exclude<IncidentState, "resolved">;

export type AlarmsData = { alarms: readonly Alarm[]; incidents: readonly Incident[]; journal: readonly JournalEntry[]; truncated: boolean };

/**
 * NF-O-ALARMI-WEB: one read of the alarms and of the incidents with their journal. 401/403 on either is "denied"
 * (nothing is shown); an empty list is a state of its own; anything else, or a throw, is "unavailable".
 */
export async function readAlarms(options?: ApiOptions): Promise<ListRead<AlarmsData>> {
  try {
    const call = createApi(options);
    const [alarms, incidents] = await Promise.all([call(ALARMS, { params: undefined, query: {}, body: undefined }), call(INCIDENTS, { params: undefined, query: {}, body: undefined })]);
    if ((!alarms.ok && (alarms.status === 401 || alarms.status === 403)) || (!incidents.ok && (incidents.status === 401 || incidents.status === 403))) return { kind: "denied" };
    if (!alarms.ok || !incidents.ok) return { kind: "unavailable" };
    return {
      kind: "ok",
      value: {
        alarms: alarms.body.alarms,
        incidents: incidents.body.incidents,
        journal: incidents.body.journal,
        truncated: alarms.body.truncated || incidents.body.truncated,
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Acknowledges one alarm. An alarm that was already acknowledged is answered with success as well. */
export function acknowledgeAlarm(alarmId: string, options?: ApiOptions) {
  return settleWrite(() => createApi(options)(ACKNOWLEDGE, { ...NONE, body: { alarmId } }), { expected: (r) => r.body.alarmId === alarmId });
}

export type OpenInput = { alarmId: string; state: OpenState; note: string; publicMessage: string };
/** Opens an incident for an alarm, for every institution (institutionId null); a blank public message is sent as null. */
export function openIncident(input: OpenInput, options?: ApiOptions) {
  const body = { institutionId: null, alarmId: input.alarmId, state: input.state, note: input.note, publicMessage: input.publicMessage === "" ? null : input.publicMessage };
  return sendWithKey(OPEN_INCIDENT, body, (requestKey) => createApi(options)(OPEN_INCIDENT, { ...NONE, body: { ...body, requestKey } }), { expected: (r) => r.body.alarmId === input.alarmId });
}

/** The incident as the form showed it: its state, when it last changed, and how many of its journal entries were read. */
export type SeenIncident = { state: IncidentState; updatedAt: string; entries: number };
export type UpdateInput = { incidentId: string; state: IncidentState; note: string; publicMessage: string; seen: SeenIncident };
/**
 * Adds a note to an incident and sets its state and the message to the institutions. `seen` stays in the page: the
 * same note and state sent from a newer incident is a new change, not a repeat of the lost one.
 */
export function updateIncident(input: UpdateInput, options?: ApiOptions) {
  const body = { incidentId: input.incidentId, state: input.state, note: input.note, publicMessage: input.publicMessage === "" ? null : input.publicMessage };
  return sendWithKey(UPDATE_INCIDENT, { ...body, seen: input.seen }, (requestKey) => createApi(options)(UPDATE_INCIDENT, { ...NONE, body: { ...body, requestKey } }), { expected: (r) => r.body.incidentId === input.incidentId && r.body.state === input.state });
}
