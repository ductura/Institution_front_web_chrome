import { conversationReview } from "./conversation-review";
import { receiptFactsFor, receiptLookupFor } from "@/client/replay-record/submitted-replay";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConversationLinks } from "./ConversationLinks";
import { afterEach, expect, it, vi } from "vitest";
import { REPLAY_PAGE_FORMAT } from "@/client/replay";
import type { SubmissionReceipt } from "@/client/submission";
import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { buildRecordV4, type V4RecordedEdit, V4_DOCUMENT_ID, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { replayEntry } from "../../shared/replay-entry/entry";
import { replayStart } from "../n09/start";
import { readConversationReplay } from "./record-facts";

const sample = vectors.find(v => v.route === "submission.submit-second.post" && v.name === "submitted")!;
const { receipt } = sample.response.body as { receipt: SubmissionReceipt };
const { assignmentId, principalId: studentId } = receipt.payload;
const teacherWork = "/api/v1/teacher/works/" + V4_DOCUMENT_ID;
const teacherReceipt = "/api/v1/teacher/assignments/" + assignmentId + "/students/" + studentId + "/submission";
const studentReceipt = "/api/v1/student/assignments/" + assignmentId + "/submission";
const evidence = "/api/v1/evidence/replay";
const insert = (text: string, source: "paste" | "editor" | "drop" = "paste"): V4RecordedEdit =>
  ({ source, edit: s => s.tr.insertText(text, s.doc.content.size - 1) });

afterEach(() => vi.unstubAllGlobals());

// Run the fixture's JSON reader in the same realm as the receipt validator
// (vmForks otherwise supplies the outer process's Object.prototype).
function response(body: unknown) {
  const reply = Response.json(body);
  reply.json = async () => JSON.parse(await reply.text());
  return reply;
}

async function fixture(onEvidence?: () => void) {
  const record = await buildRecordV4([
    [insert("zora", "drop"), insert("😀abc"), insert("otok", "editor")],
    [insert("kiša"), insert("dan"), insert("puno veći unos")],
  ]);
  const payload = {
    ...receipt.payload, documentId: V4_DOCUMENT_ID, revision: 2,
    artifactSha256: JSON.parse(record.segments[1]!).finalDocumentHash,
    evidenceHeadSegmentHash: record.head!.segmentHash,
  };
  const signed = { ...receipt, payload, payloadDigestSha256: await sha256WebCrypto(canonicalizeJcs(payload)) };
  const state = { active: signed as SubmissionReceipt | null, confirmed: signed as SubmissionReceipt | null, close: false };
  const calls: string[] = [];
  vi.stubGlobal("location", { origin: "http://localhost" });
  vi.stubGlobal("fetch", async (input: URL | Request | string) => {
    const path = new URL(input instanceof Request ? input.url : input).pathname;
    calls.push(path);
    if (path === teacherWork) return response({
      assignmentId, documentId: V4_DOCUMENT_ID, studentId, studentName: "Sintetična Studentica",
      state: "predano", prevDocumentId: null, nextDocumentId: null,
    });
    if (path === teacherReceipt || path === studentReceipt) {
      return state.confirmed ? response({ state: "potvrdeno", receipt: state.confirmed }) : new Response(null, { status: 403 });
    }
    if (path === evidence) {
      onEvidence?.();
      if (state.close) state.active = null;
      return response({
        replayFormat: REPLAY_PAGE_FORMAT, segmentCount: 2, head: record.head,
        from: 0, next: null, startDocument: V4_START_JCS, segments: record.segments, resumeDocuments: {},
      });
    }
    return new Response(null, { status: 404 });
  });
  return { state, signed, calls };
}

for (const role of ["student", "teacher"] as const) {
  const routes = role === "teacher" ? [teacherWork, teacherReceipt] : [studentReceipt];

  it(role + " uses its existing authorised reads once and opens four exact pinned steps", async () => {
    const { state, signed, calls } = await fixture();
    const review = conversationReview(3, { version: 3, kind: "approved", card: "Opis", notice: "Obavijest" });
    const result = await readConversationReplay(() => state.active, role, "/aplikacija", review.signal);
    expect(calls).toEqual([...routes, evidence]);
    if (result?.replay.kind !== "ok") throw new Error(result?.replay.kind);
    expect(receiptFactsFor(result.replay.player, 2)).toBeNull();
    expect(receiptLookupFor(result.replay.player, 2, role)).toBeNull();
    const changes = result.replay.player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
    const path = role === "teacher" ? "/nastavnik/rad/" + V4_DOCUMENT_ID : "/student/radni-prostor/" + assignmentId;
    const origin = role === "teacher" ? "summary" : "submission";
    expect(result.links()).toEqual([2, 3, 4, 5].map(step => ({
      step, characters: step === 5 ? 3 : 4, source: step === 3 ? "editor" : "paste",
      href: `/aplikacija${path}/reprodukcija?iz=${origin}&promjena=${step}&predano=2`,
    })));
    const render = () => renderToStaticMarkup(h(ConversationLinks, { preview: { review, read: result } }));
    const html = render();
    expect(html.match(/<a href=/g)).toHaveLength(4);
    expect(html).toContain("Korak 2 u zapisu, lijepljenje teksta");
    expect(html).toContain("Korak 3 u zapisu, umetanje teksta u uređivaču");
    expect(html).toContain("Moguća objašnjenja");
    expect(html).toContain("više koraka zajedno");
    expect(html).not.toMatch(/Sintetična|😀abc|otok|kiša|veći unos|[a-f0-9]{64}|<button|<form/);
    for (const { href, step } of result.links()) {
      expect(html).toContain('href="' + href.replaceAll("&", "&amp;") + '"');
      const entry = replayEntry(href.slice(href.indexOf("?")), path, role);
      expect(replayStart(entry.target, changes, [])?.index).toBe(step);
    }
    state.active = { ...signed, payload: { ...signed.payload, submissionId: "nova" } };
    expect(result.links()).toEqual([]);
    expect(render()).toBe("");
    state.active = signed;
    expect(result.links()).toEqual([]);
    expect(calls).toEqual([...routes, evidence]);
  });

  it(role + " loses all four facts and the player on the first pause of this version", async () => {
    const { state, calls } = await fixture();
    const approved = { version: 3, kind: "approved", card: "Opis", notice: "Obavijest" };
    const review = conversationReview(3, approved);
    const result = await readConversationReplay(() => state.active, role, "", review.signal);
    expect(result?.links()).toHaveLength(4);
    expect(result?.boundTo(conversationReview(3, approved).signal)).toBe(false);
    review.update({ version: 3, kind: "paused", notice: "Stanka" });
    review.update(approved);
    expect(result?.links()).toEqual([]);
    expect(result?.replay.kind).toBe("signedOut");
    expect(calls).toEqual([...routes, evidence]);
  });

  it(role + " drops an in-flight replay and sends no new request while paused", async () => {
    const review = conversationReview(3, { version: 3, kind: "approved", card: "Opis", notice: "Obavijest" });
    const { state, calls } = await fixture(() => review.update({ version: 3, kind: "paused", notice: "Stanka" }));
    const read = () => readConversationReplay(() => state.active, role, "", review.signal);
    const result = await read();
    expect(result?.links()).toEqual([]);
    expect(result?.replay.kind).toBe("signedOut");
    expect(await read()).toBeNull();
    expect(calls).toEqual([...routes, evidence]);
  });

  it(role + " discards a closed view even when the same receipt has already reopened", async () => {
    const { state, calls } = await fixture();
    const view = new AbortController();
    const read = () => readConversationReplay(() => state.active, role, "", view.signal);
    const result = await read();
    expect(result?.links()).toHaveLength(4);
    view.abort();
    expect(result?.links()).toEqual([]);
    expect(result?.replay.kind).toBe("signedOut");
    expect(await read()).toBeNull();
    expect(calls).toEqual([...routes, evidence]);
  });

  it(role + " withholds links after a denial, digest mismatch, supersession or late cancellation", async () => {
    const { state, signed, calls } = await fixture();
    const read = () => readConversationReplay(() => state.active, role, "", new AbortController().signal);
    state.confirmed = null;
    expect((await read())?.links()).toEqual([]);
    expect(calls.splice(0)).toEqual(routes);
    state.confirmed = { ...signed, payloadDigestSha256: "a".repeat(64) };
    expect((await read())?.links()).toEqual([]);
    expect(calls.splice(0)).toEqual(routes);
    state.confirmed = signed;
    state.active = { ...signed, payload: { ...signed.payload, submissionId: "stara" } };
    expect((await read())?.links()).toEqual([]);
    expect(calls.splice(0)).toEqual(routes);
    state.active = { ...signed, payload: { ...signed.payload, revision: 1 } };
    expect((await read())?.links()).toEqual([]);
    expect(calls.splice(0)).toEqual(routes);
    state.active = signed;
    state.close = true;
    expect((await read())?.links()).toEqual([]);
    expect(await read()).toBeNull();
  });
}
