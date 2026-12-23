// ARH-S9b: support.problem-report.post with its requestKey, for the host's two forms ("Prijavi problem" and "Prijavite
// prepreku"). The same report after a lost answer repeats the same write, so the shared texts that warn of a second
// record do not hold here. The editor's own form sends without a key and keeps those texts.
import { createApi, type ApiOptions } from "@/client/api";
import { formView, type FormState } from "@/components/support";
import type { ProblemReportCall } from "@/components/support/problem-report-send";

import { sendWithKey } from "../actions/request-key";
import { problemReportHr } from "./messages.hr";

/** `place` tells the forms apart, so an unsettled report in one never takes the key of the other. */
export function keyedReportCall(place: "help" | "barrier", options?: ApiOptions): ProblemReportCall {
  return async (id, { body }) => {
    const out = await sendWithKey(`${id}:${place}`, body, (requestKey) =>
      createApi(options)(id, { params: undefined, query: undefined, body: { ...body, requestKey } }), { expected: (r) => typeof r.body?.reference === "string" });
    if (out.kind === "done") return { ok: true, status: out.result.status, body: out.result.body };
    // The form reads a 503 as "the record is not confirmed"; every unknown outcome is that one case.
    // So is a refusal after a lost answer, except 401 and a 422, whose texts do not deny the earlier report.
    if (out.kind !== "refused" || (out.unconfirmed && out.status !== 401 && out.status !== 422)) return { ok: false, status: 503 };
    return { ok: false, status: out.status, code: out.code };
  };
}

const UNCONFIRMED: readonly string[] = ["support.failure.network", "support.failure.timeout", "support.failure.unavailable", "support.failure.unknown"];

/** `formView` with the text that is true of a report sent with a key. */
export function keyedFormView(state: FormState, now: number): ReturnType<typeof formView> {
  const view = formView(state, now);
  return state.step.kind === "failed" && UNCONFIRMED.includes(state.step.messageKey) ? { ...view, alert: problemReportHr.unconfirmed } : view;
}
