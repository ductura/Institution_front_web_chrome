// OPORAVAK-SLANJA: the invented institution server of the submission specs: the VIZ "puno" scenario whose version, commits
// and submission are kept per test.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { FIKSNI_DATUM } from "../../test-fakes/viz-scenariji";
import { generatedServer } from "../viz/server";
import type { Page } from "./test";

const START = "Zajednički početak";

export const version = (first: string, atoms: Record<string, unknown>[] = [], blocks: Record<string, unknown>[] = []) => {
  const doc = structuredClone(FIXTURE_V4) as { nodes: Record<string, unknown>[] };
  doc.nodes = [{ type: "paragraph", id: "10000000-0000-4000-8000-000000000001", children: [{ type: "text", text: first, marks: [] }, ...atoms] }, ...blocks];
  return Buffer.from(canonicalizeJcs(doc)).toString("base64");
};
const hashOf = (document: string) => createHash("sha256").update(Buffer.from(document, "base64")).digest("hex");
export const textOf = (body: Record<string, unknown>) => Buffer.from(String(body.document), "base64").toString("utf8");

type Commit = { baseRevision: number; clientTransactionId: string; document: string; segments: string[]; stepsNotReceived?: true };
export type ConflictCode = "stale_base" | "chain_conflict" | "not_continuous";
/** `conflict`: a refused commit is answered with this 409 in place of 422. `refusing`: commits are refused for good, `refused` counts them; `hang`: openings wait; `closed`: another device submitted the work. */
type Server = { attach: (page: Page) => Promise<void>; refusing: boolean; conflict?: ConflictCode; refused: number; hang: boolean; closed: boolean; waiting: number; revision: number; document: string; head: Record<string, unknown>; commits: Commit[]; submitted: number[] };

export async function serve(page: Page, initialHead?: { headSegmentHash: string; lastSequenceTo: number }): Promise<Server> {
  const state: Server = { attach, refusing: true, refused: 0, hang: false, closed: false, waiting: 0, revision: 0, document: version(START), head: initialHead ?? {}, commits: [], submitted: [] };
  const fake = generatedServer("puno", {}, initialHead?.headSegmentHash);
  let opened: Record<string, unknown> = {};
  async function attach(tab: Page) {
    await tab.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await tab.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const response = () => fake.answer("student", request.method(), path, request.postData());
      if (path.startsWith("/api/v1/evidence/commit")) {
        const sent = request.postDataJSON() as Commit;
        if (state.refusing) state.refused += 1;
        if (state.refusing && state.conflict !== undefined) {
          return route.fulfill({ status: 409, json: { status: state.conflict, currentRevision: state.revision, documentHash: hashOf(state.document), ...opened } });
        }
        if (state.refusing) return route.fulfill({ status: 422, json: { status: "invalid" } });
        state.commits.push(sent);
        const answer = response();
        if (answer === "hang") return;
        const events = (JSON.parse(Buffer.from(sent.segments[0]!, "base64").toString("utf8")) as { events: { sequence: number }[] }).events;
        Object.assign(state, { revision: sent.baseRevision + 1, document: sent.document,
          head: { headSegmentHash: sent.clientTransactionId.replace(/^seg-/u, ""), lastSequenceTo: events.at(-1)!.sequence } });
        return route.fulfill(answer);
      }
      if (request.method() === "GET" && /\/declaration-v\d$/u.test(path)) {
        return route.fulfill({ json: { submitted: false, currentRevision: state.revision, version: 0, formText: null, currentForm: null, declarationSha256: null, uploads: [], state: "none", draft: null, payload: null } });
      }
      if (request.method() === "POST" && /submission/u.test(path)) state.submitted.push((request.postDataJSON() as { revision: number }).revision);
      const answer = response();
      if (answer === "hang") return;
      if (path !== "/api/v1/evidence/open") return route.fulfill(answer);
      if (state.hang) { state.waiting += 1; return; }
      const result = JSON.parse(answer.body ?? "{}");
      delete result.schemaVersion;
      state.revision ||= result.currentRevision;
      opened = { headSegmentHash: result.headSegmentHash, lastSequenceTo: result.lastSequenceTo, ...state.head };
      return route.fulfill({ json: { ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        document: state.document, documentHash: hashOf(state.document), currentRevision: state.revision, ...state.head, ...(state.closed ? { submitted: true } : {}) } });
    });
  }
  await attach(page);
  return state;
}
