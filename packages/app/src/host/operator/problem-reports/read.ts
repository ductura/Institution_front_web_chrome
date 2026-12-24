import { problemReportsMessages as t } from "./messages.hr";
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import type { ListRead } from "../../shared/actions/action-list";
import { sendWithKey } from "../../shared/actions/request-key";
import { settleWrite } from "../../shared/actions/write-outcome";

const LIST = "support.problem-reports.get";
const STATUS = "support.problem-report-status.post";
export type ReportsData = Extract<ApiResult<typeof LIST>, { ok: true }>["body"];
export type Report = ReportsData["reports"][number];
export type ReportStatus = Report["status"];

/** NF-7 OA-7: the reports one reader may see; 401/403 is "denied", anything else "unavailable". */
export async function readReports(options?: ApiOptions): Promise<ListRead<ReportsData>> {
  try {
    const answer = await createApi(options)(LIST, { params: undefined, query: {}, body: undefined });
    if (answer.ok) return { kind: "ok", value: answer.body };
    if (answer.status === 401 || answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}

/** Sets the state of one report (received or resolved); the page shows the new state only after the list is read again. */
export function setReportStatus(reference: string, status: ReportStatus, options?: ApiOptions) {
  return settleWrite(() => createApi(options)(STATUS, { params: { reference }, query: undefined, body: { status } }), { expected: (r) => r.body.reference === reference && r.body.status === status });
}

const OPEN_INCIDENT = "ops.incidents.post";

/**
 * Escalates one report into an incident (state "investigating"). Only the reference and the category go
 * into the incident's note: the student's own description never leaves the report (PRODUCT §5).
 */
export function escalateReport(reference: string, categoryLabel: string, options?: ApiOptions) {
  const body = { institutionId: null, alarmId: null, state: "investigating", note: incidentNote(reference, categoryLabel), publicMessage: null } as const;
  return sendWithKey(`${OPEN_INCIDENT}:report:${reference}`, body, (requestKey) =>
    createApi(options)(OPEN_INCIDENT, { params: undefined, query: undefined, body: { ...body, requestKey } }));
}

const incidentNote = (reference: string, category: string) => t.incidentNote.replace("{reference}", reference).replace("{category}", category);
