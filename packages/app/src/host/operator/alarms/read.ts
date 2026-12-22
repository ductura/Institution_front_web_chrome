import { createApi, type ApiOptions, type ApiResult } from "@/client/api";
import { answerWithKey } from "../../shared/actions/request-key";
import { whyAfterUnknown, type AfterUnknown } from "../../shared/actions/write-outcome";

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
type AlarmsRead = { kind: "ready"; data: AlarmsData } | { kind: "denied" | "unavailable" };
export type AlarmsState = AlarmsRead | { kind: "loading" };

/**
 * What a write came to: only "done" is a saved change; the rest are shown as refused or unconfirmed, never as done.
 * `incident` is the incident as the server stored it. `why`: refused now, but an earlier attempt with the same
 * content is still unknown, so "nothing was written" may not be said.
 */
export type WriteResult = { kind: "done"; changed: boolean; incident?: Incident } | { kind: "denied" | "invalid" } | { kind: "failed"; why?: AfterUnknown };

/**
 * NF-O-ALARMI-WEB: one read of the alarms and of the incidents with their journal. 401/403 on either is "denied"
 * (nothing is shown); an empty list is a state of its own; anything else, or a throw, is "unavailable".
 */
export async function readAlarms(options?: ApiOptions): Promise<AlarmsRead> {
  try {
    const call = createApi(options);
    const [alarms, incidents] = await Promise.all([call(ALARMS, { params: undefined, query: {}, body: undefined }), call(INCIDENTS, { params: undefined, query: {}, body: undefined })]);
    if ((!alarms.ok && (alarms.status === 401 || alarms.status === 403)) || (!incidents.ok && (incidents.status === 401 || incidents.status === 403))) return { kind: "denied" };
    if (!alarms.ok || !incidents.ok) return { kind: "unavailable" };
    return {
      kind: "ready",
      data: {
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

function refused(answer: { status: number; reason?: string; unconfirmed?: true }): WriteResult {
  const why = whyAfterUnknown(answer);
  if (why !== undefined) return { kind: "failed", why };
  const { status } = answer;
  if (status === 401 || status === 403) return { kind: "denied" };
  return status === 422 ? { kind: "invalid" } : { kind: "failed" };
}

/** Acknowledges one alarm; the server answers "changed: false" when it was already acknowledged. */
export async function acknowledgeAlarm(alarmId: string, options?: ApiOptions): Promise<WriteResult> {
  try {
    const answer = await createApi(options)(ACKNOWLEDGE, { ...NONE, body: { alarmId } });
    return answer.ok ? { kind: "done", changed: answer.body.changed } : refused(answer);
  } catch {
    return { kind: "failed" };
  }
}

export type OpenInput = { alarmId: string; state: OpenState; note: string; publicMessage: string };
/** Opens an incident for an alarm, for every institution (institutionId null); a blank public message is sent as null. */
export async function openIncident(input: OpenInput, options?: ApiOptions): Promise<WriteResult> {
  try {
    const body = { institutionId: null, alarmId: input.alarmId, state: input.state, note: input.note, publicMessage: input.publicMessage === "" ? null : input.publicMessage };
    const answer = await answerWithKey(OPEN_INCIDENT, body, (requestKey) => createApi(options)(OPEN_INCIDENT, { ...NONE, body: { ...body, requestKey } }));
    return answer.ok ? { kind: "done", changed: true, incident: answer.body } : refused(answer);
  } catch {
    return { kind: "failed" };
  }
}

/** The incident as the form showed it: its state, when it last changed, and how many of its journal entries were read. */
export type SeenIncident = { state: IncidentState; updatedAt: string; entries: number };
export type UpdateInput = { incidentId: string; state: IncidentState; note: string; publicMessage: string; seen: SeenIncident };
/**
 * Adds a note to an incident and sets its state and the message to the institutions. `seen` stays in the page: the
 * same note and state sent from a newer incident is a new change, not a repeat of the lost one.
 */
export async function updateIncident(input: UpdateInput, options?: ApiOptions): Promise<WriteResult> {
  try {
    const body = { incidentId: input.incidentId, state: input.state, note: input.note, publicMessage: input.publicMessage === "" ? null : input.publicMessage };
    const answer = await answerWithKey(UPDATE_INCIDENT, { ...body, seen: input.seen }, (requestKey) => createApi(options)(UPDATE_INCIDENT, { ...NONE, body: { ...body, requestKey } }));
    return answer.ok ? { kind: "done", changed: true, incident: answer.body } : refused(answer);
  } catch {
    return { kind: "failed" };
  }
}
