// @vitest-environment jsdom
// A single invented assignment crosses the teacher and student clients.
// Only HTTP is simulated. A receipt for an earlier revision must not close the new round.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { assert, expect, it } from "vitest";
import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { createApi } from "@/client/api";
import { returnWorkForRevision } from "@/client/return-for-revision";
import { readRevisionDue } from "@/client/revision-due";
import { submitWork, type SubmissionReceipt } from "@/client/submission";
import { nextOf } from "../submit/model";
import { readStudentHistory, type HistoryCall } from "../history/contract";
import { historyRows } from "../history/model";
import { type RevisionCall } from "./contract";
import RevisionNotice from "./RevisionNotice";
import { stubCall } from "../../../shared/api-call-stub";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps the submitted work, teacher feedback and revised attempt together after a stale acknowledgement", async () => {
  const submitted = vectors.find(v => v.route === "submission.submit-fourth.post" && v.name === "submitted")!
    .response.body as { status: string; receipt: SubmissionReceipt };
  const initial = submitted.receipt.payload;
  const { assignmentId, documentId, revision } = initial;
  const corrected = { ...initial, revision: revision + 2, submissionId: "00000000-0000-4000-8000-000000000022",
    requestedAt: "2026-12-20T22:05:11.000000Z", signedAt: "2026-12-20T22:05:12.000000Z" };
  const comment = "Ogledna uputa za doradu zaključka.";
  const revisionDueAt = "2026-12-20T22:59:00.000Z";
  const returnedAt = "2026-12-20T21:40:00.000Z";
  const id = "00000000-0000-4000-8000-000000000a06";
  const requests: string[] = [];
  let receipt = submitted.receipt;
  const fetchImpl: typeof fetch = async (input, init) => {
    const path = new URL(String(input)).pathname;
    requests.push(`${init?.method} ${path}`);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (path === "/api/v1/submission/v4" && body.documentId === documentId
      && body.revision === (requests.length === 1 ? revision : corrected.revision)) {
      return Response.json({ status: "submitted", receipt, message: null });
    }
    if (path === `/api/v1/works/${documentId}/return-for-revision` && body.revisionDueAt === revisionDueAt) {
      expect(body).toEqual({ comment, revisionDueAt, expectedSubmissionId: initial.submissionId });
      return Response.json({ id, state: "returned_for_revision", round: 1, returnedAt, comment: body.comment, revisionDueAt: body.revisionDueAt });
    }
    if (path === `/api/v1/works/${documentId}/revision-due`) {
      return Response.json({ returned: { round: 1, revisionDueAt, returnedAt } });
    }
    return new Response(null, { status: 404 });
  };
  const api = { fetchImpl, baseUrl: "https://ductura.example.invalid" };
  const client = createApi(api);
  const input = { assignmentId, documentId, revision };
  expect(nextOf(await submitWork(input, { api }))).toEqual({ go: "receipt" });
  const result = await returnWorkForRevision(documentId, comment, revisionDueAt, initial.submissionId, client);
  assert(result.kind === "returned");
  const notification = { id, targetId: assignmentId, documentId, comment: result.round.comment,
    revisionDueAt: result.round.revisionDueAt, createdAt: result.round.returnedAt, readAt: null };
  const call = stubCall<RevisionCall>(async () => ({ ok: true, status: 200, body: { notifications: [notification], nextBefore: null } }));
  const host = document.createElement("div");
  const root = createRoot(host);
  const resubmitHref = `/aplikacija/student/radni-prostor/${assignmentId}/predaja/slanje`;
  try {
    await act(async () => root.render(createElement(RevisionNotice, {
      assignmentId, resubmitHref, call: () => call, onDeclaration: true,
      readDue: doc => readRevisionDue(doc, client),
    })));
    expect(host.textContent).toContain(comment);
    expect(host.textContent).toContain("pregledajte izjavu");
    expect(host.querySelector("a")?.getAttribute("href")).toBe(resubmitHref);
    expect(host.querySelector("button")).toBeNull();
  } finally {
    act(() => root.unmount());
  }
  const revised = { ...input, revision: corrected.revision };
  const stale = await submitWork(revised, { api });
  expect(stale.kind).toBe("nepoznato");
  expect(nextOf(stale).go).toBeNull();
  receipt = { ...receipt, payload: corrected };
  const confirmed = await submitWork(revised, { api });
  expect(nextOf(confirmed)).toEqual({ go: "receipt" });
  expect(requests).toEqual(["POST /api/v1/submission/v4", `POST /api/v1/works/${documentId}/return-for-revision`,
    `GET /api/v1/works/${documentId}/revision-due`, "POST /api/v1/submission/v4", "POST /api/v1/submission/v4"]);
  const events = [initial, corrected].map((p, index) => ({ kind: "submission", id: p.submissionId, attempt: index + 1,
    submissionId: p.submissionId, revision: p.revision, at: new Date(p.requestedAt).toISOString(), afterDeadline: false, receipt: null }));
  const history = stubCall<HistoryCall>(async (_, args) => ({ ok: true, status: 200, body: {
    withdrawalAllowed: false, dueAt: revisionDueAt, events: args.params.assignmentId === assignmentId ? events : [],
  } }));
  const read = await readStudentHistory(history, assignmentId);
  assert(read.kind === "ready");
  expect(historyRows(read.history.events).map(row => [row.attempt, row.state.kind])).toEqual([[2, "current"], [1, "earlier"]]);
});
