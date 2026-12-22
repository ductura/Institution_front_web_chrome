// The port of the questionnaire author (WEB-V18-UPITNIK-AUTOR; server routes SRV-V18-UPITNIK-AUTOR and -ISPUNJAVANJE):
// the contract client of src/client, never a network call of its own. 401 is "signed out", 404 is "not found"
// (foreign, unknown and malformed ids look the same), 409 a conflict, 422 or a refused input "invalid"; every other
// failure, a broken connection or a body that is not the contract's shape is "unavailable", never an empty list; the
// same of a write is "unconfirmed", since the server may have written it.
import type { createApi } from "../../../../../../src/client/api";
import { writeOutcome, type AnyAnswer } from "../../shared/actions/write-outcome";
import type { Answer, Body, ListItem, Questionnaire } from "./model";

export type Api = ReturnType<typeof createApi>;
export type Failure = "signedOut" | "notFound" | "conflict" | "invalid" | "unavailable" | "unconfirmed";
export type Result<T> = { kind: "ready"; value: T } | { kind: Failure };

export type QuestionnairePort = {
  list(courseId: string): Promise<Result<ListItem[]>>;
  read(id: string): Promise<Result<Questionnaire>>;
  create(courseId: string, body: Body): Promise<Result<Questionnaire>>;
  change(id: string, body: Body): Promise<Result<Questionnaire>>;
  setState(id: string, state: "open" | "closed"): Promise<Result<"open" | "closed">>;
  addSheet(id: string, answers: Answer[]): Promise<Result<null>>;
};

type Refused = Extract<AnyAnswer, { ok: false }>;

function failure(answer: Refused): Failure {
  switch (answer.status) {
    case 401: return "signedOut";
    case 404: return "notFound";
    case 409: return "conflict";
    case 0: return answer.code === "client_rejected" ? "invalid" : "unavailable";
    case 422: return "invalid";
    default: return "unavailable";
  }
}

const lost = (answer: Refused): Failure => (writeOutcome(answer).kind === "unconfirmed" ? "unconfirmed" : failure(answer));

/** A migration route's answer may carry no body for the type; a 200 without one is not what the contract says. */
function got<T>(body: T | undefined, missing: Failure = "unavailable"): Result<T> {
  return body === undefined ? { kind: missing } : { kind: "ready", value: body };
}

async function guarded<T>(run: () => Promise<Result<T>>, thrown: Failure = "unavailable"): Promise<Result<T>> {
  try {
    return await run();
  } catch {
    return { kind: thrown };
  }
}

/** The port over the contract client; tests give a client over a fake transport. */
export function questionnairePort(call: Api): QuestionnairePort {
  return {
    list: (courseId) => guarded(async () => {
      const r = await call("teacher.questionnaires.get", { params: { courseId }, query: undefined, body: undefined });
      return r.ok ? got(r.body?.questionnaires.slice()) : { kind: failure(r) };
    }),
    read: (id) => guarded(async () => {
      const r = await call("teacher.questionnaire.get", { params: { id }, query: undefined, body: undefined });
      return r.ok ? got(r.body) : { kind: failure(r) };
    }),
    create: (courseId, body) => guarded(async () => {
      const r = await call("teacher.questionnaires.post", { params: { courseId }, query: undefined, body });
      return r.ok ? got(r.body, "unconfirmed") : { kind: lost(r) };
    }, "unconfirmed"),
    change: (id, body) => guarded(async () => {
      const r = await call("teacher.questionnaire.patch", { params: { id }, query: undefined, body });
      return r.ok ? got(r.body, "unconfirmed") : { kind: lost(r) };
    }, "unconfirmed"),
    setState: (id, state) => guarded(async () => {
      const r = await call("teacher.questionnaire-state.post", { params: { id }, query: undefined, body: { state } });
      return r.ok ? got(r.body?.state, "unconfirmed") : { kind: lost(r) };
    }, "unconfirmed"),
    addSheet: (id, answers) => guarded<null>(async () => {
      const r = await call("teacher.questionnaire-manual-responses.post", { params: { id }, query: undefined, body: { answers } });
      return r.ok ? { kind: "ready", value: null } : { kind: lost(r) };
    }, "unconfirmed"),
  };
}
