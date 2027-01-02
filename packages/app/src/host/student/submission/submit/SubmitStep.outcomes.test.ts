// @vitest-environment jsdom
// WEB-NUZ-PREDAJA-2 (NF-3 PR-7, PR-8, PR-9, PR-17): the dialog says only what is true, a late submission is
// confirmed twice, a refused or unknown outcome is a panel of its own, and an unknown one is read again.
// Invented work, title and deadlines only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import type { SubmissionReceipt, SubmitInput } from "../../../../../../../src/client/submission";
import { emptyDocument, newNodeId, paragraphNode, textNode } from "../../../../../../editor-core/src/document/document";
import { AtomicDexieJournal } from "../../../../../../editor-core/src/journal/atomic-dexie-journal";
import type { readReceiptDraft } from "./receipt-draft";

import { ASSIGNMENT, CONFIRMED, DRAFT, gateServer } from "../summary/declaration-gate.fixture";
import { submitText as t } from "./messages.hr";
import SubmitStep from "./SubmitStep";
import type { Timing } from "./timing";
import { rehearsalMessagesHr as r } from "../../../../../../../src/components/editor/submission-rehearsal/messages.hr.ts";

const push = vi.fn();
const submitWork = vi.fn();
const readSubmissionState = vi.fn();
const draftMark = vi.fn<typeof readReceiptDraft>();
const initialWork = { kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ type: "paragraph", children: [{ text: "Ogledni tekst rada.", marks: [] }] }] };
let work = initialWork;
const hasNewer = vi.fn(async (_documentId: string) => false);
const router = { push };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../../../ProblemReportHelp", () => ({ default: () => h("button", { type: "button" }, "Prijavi problem") }));
vi.mock("./local-hold", () => ({ deviceHasNewer: (id: string) => hasNewer(id), deviceText: async (id: string) => ({ kind: await hasNewer(id) ? "pending" : "clear" }), sendLatestFromDevice: async () => null }));
vi.mock("./receipt-draft", async (actual) => ({
  ...await actual<object>(), readReceiptDraft: (id: string) => draftMark(id),
}));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => work,
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({
  ...(await actual<object>()),
  submitWork: (...a: unknown[]) => submitWork(...a),
  readSubmissionState: (...a: unknown[]) => readSubmissionState(...a),
}));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DUE = "2026-11-12T22:59:00.000Z";
const NOT_REQUIRED = { ...DRAFT, state: "none", currentForm: null, draft: null, payload: null };

let root: Root | null = null;
beforeEach(() => { work = initialWork; push.mockReset(); submitWork.mockReset(); readSubmissionState.mockReset(); hasNewer.mockReset(); hasNewer.mockResolvedValue(false);
  draftMark.mockReset().mockResolvedValue({ scope: "a".repeat(64), session: "test-session", held: false, sequence: null });
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const settle = () => act(async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); });
async function mount(options: { assignmentId?: string; gate?: unknown; timing?: Timing } = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const gate = gateServer(() => options.gate ?? CONFIRMED).read;
  await act(async () => {
    root?.render(h(SubmitStep, { assignmentId: options.assignmentId ?? ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: DUE, timing: options.timing, declarationGate: gate }));
  });
  await settle();
  return host;
}
const pageSubmit = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent === t.submit && !b.closest("dialog"));
const dialogSubmit = () => [...document.querySelectorAll("dialog button")].find((b) => b.textContent === t.submit) as HTMLButtonElement | undefined;
const byText = (host: HTMLElement, text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
async function openDialog(host: HTMLElement) { await act(async () => { pageSubmit(host)?.click(); }); }
async function submit(host: HTMLElement) {
  await openDialog(host);
  await act(async () => { dialogSubmit()?.click(); });
  await settle();
}

describe("PR-7 the dialog 'Predati rad?'", () => {
  it("says 's izjavom' only when the server holds a confirmed declaration, with the word count", async () => {
    const host = await mount();
    await openDialog(host);
    expect(document.querySelector("dialog")?.textContent).toContain("Predaje se tekst rada „Ogledni rad” spremljen na poslužitelju, s izjavom. Riječi: 3.");
    expect(document.activeElement).toBe(dialogSubmit());
  });

  it("without a declaration asked for, says nothing of one and names it in the panel", async () => {
    const host = await mount({ gate: NOT_REQUIRED });
    expect(host.textContent).toContain(r.declarationNotRequired);
    await openDialog(host);
    const text = document.querySelector("dialog")?.textContent ?? "";
    expect(text).toContain("spremljen na poslužitelju. Riječi: 3.");
    expect(text).not.toContain("izjav");
  });

  it("a late submission is confirmed a second time before 'Predaj rad' sends", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    const host = await mount({ timing: { kind: "late", dueAt: DUE } });
    expect(host.textContent).toContain("Rok je prošao 12. 11. 2026. u 23:59.");
    await openDialog(host);
    expect(document.querySelector("dialog")?.textContent).toContain(t.dialogLate);
    const box = document.getElementById("sb-late-ok") as HTMLInputElement;
    expect(document.activeElement).toBe(box);
    expect(dialogSubmit()?.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(dialogSubmit()?.getAttribute("aria-describedby") ?? "")?.textContent).toBe(t.lateConfirmWhy);
    await act(async () => { dialogSubmit()?.click(); });
    expect(submitWork).not.toHaveBeenCalled();
    await act(async () => { box.click(); });
    expect(dialogSubmit()?.hasAttribute("aria-disabled")).toBe(false);
    await act(async () => { dialogSubmit()?.click(); });
    await settle();
    expect(submitWork).toHaveBeenCalledTimes(1);
  });

  it("the teacher's exception names its deadline, its tag, and is confirmed like a late submission", async () => {
    const host = await mount({ timing: { kind: "exception", dueAt: DUE, until: "2026-11-25T22:59:00.000Z" } });
    expect(host.textContent).toContain("Iznimka do 25. 11. 2026.");
    expect(host.textContent).toContain(t.late.exceptionDue);
    await openDialog(host);
    expect(document.querySelector("dialog")?.textContent).toContain("iznimno odobrio kasnu predaju do 25. 11. 2026. u 23:59");
    expect(dialogSubmit()?.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("PR-8 a refused submission is a panel of its own", () => {
  it("without 'Predaj rad'; 'Pokušaj ponovno' waits while the device holds unconfirmed text", async () => {
    // The checks on opening the dialog and before sending find nothing newer (INT-16); afterwards the device still holds unconfirmed text.
    hasNewer.mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
    submitWork.mockResolvedValue({ kind: "odbijeno", reason: "segment_unsigned" });
    const host = await mount();
    await submit(host);
    expect(host.textContent).toContain(t.refusedTitle);
    expect(pageSubmit(host)).toBeUndefined();
    expect(host.textContent).toContain(t.notSavedLine);
    const retry = byText(host, t.retryAgain);
    expect(retry?.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(retry?.getAttribute("aria-describedby") ?? "")?.textContent).toBe(t.retryWhy);
    expect([...host.querySelectorAll("a")].some((a) => a.textContent === t.openWorkspace)).toBe(true);
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.blocked.segment_unsigned);
  });

  it("'Pokušaj ponovno' opens once the text is on the server, and leads back to the panel with 'Predaj rad'", async () => {
    submitWork.mockResolvedValue({ kind: "odbijeno", reason: "no_evidence" });
    const host = await mount();
    await submit(host);
    await settle();
    expect(host.textContent).toContain(t.retryReady);
    const retry = byText(host, t.retryAgain);
    expect(retry?.hasAttribute("aria-disabled")).toBe(false);
    await act(async () => { retry?.click(); });
    await settle();
    expect(pageSubmit(host)).toBeDefined();
    expect(submitWork).toHaveBeenCalledTimes(1);
  });

  it("a recorded submission says its receipt is being prepared, and offers no second sending (R-203)", async () => {
    const state = { kind: "ceka", revision: 2, requestedAt: "2026-11-20T09:00:00.000000Z" } as const;
    submitWork.mockResolvedValue({ kind: "stanje", revision: 2, state });
    const host = await mount();
    await submit(host);
    expect(host.textContent).toContain("Predaja je zabilježena 20. 11. 2026. u 10:00.");
    expect(host.textContent).toContain("Potvrda se još priprema. Rad ne trebate slati ponovno");
    expect(host.textContent).not.toContain(t.incompleteTitle);
    expect(host.textContent).not.toContain(t.unknown);
    expect(pageSubmit(host)).toBeUndefined();
    expect(submitWork).toHaveBeenCalledTimes(1);
  });

  it("an unfinished submission names the request time the server holds, and no procedure it does not name", async () => {
    submitWork.mockResolvedValue({ kind: "nedovrseno" });
    readSubmissionState.mockResolvedValue({ kind: "ceka", revision: 2, requestedAt: "2026-11-20T09:00:00.000000Z" });
    const host = await mount();
    await submit(host);
    expect(host.textContent).toContain(t.incompleteTitle);
    expect(host.textContent).toContain("Vrijeme Vašeg zahtjeva (20. 11. 2026. u 10:00) je zabilježeno");
    expect(host.textContent).toContain(t.incompleteUnavailable);
    expect(pageSubmit(host)).toBeUndefined();
  });

  it.each([
    { kind: "late", dueAt: DUE },
    { kind: "late", dueAt: DUE, allowed: true },
  ] as const)("409 not_open names the passed deadline without inventing a ban on late work (%j)", async (timing) => {
    submitWork.mockResolvedValue({ kind: "greska", code: "not_open" });
    const host = await mount({ timing });
    if ("allowed" in timing) expect(host.textContent).toContain(t.late.pastAllowed.replace("{due}", "12. 11. 2026. u 23:59"));
    await openDialog(host);
    await act(async () => { (document.getElementById("sb-late-ok") as HTMLInputElement).click(); });
    await act(async () => { dialogSubmit()?.click(); });
    await settle();
    expect(host.textContent).toContain(t.late.forbiddenTitle);
    expect(host.textContent).toContain("Rok je bio 12. 11. 2026. u 23:59.");
    expect(host.textContent).not.toContain(t.late.forbiddenMeta);
    expect(submitWork).toHaveBeenCalledTimes(1);
    expect(pageSubmit(host)).toBeUndefined();
    await act(async () => { byText(host, t.back)?.click(); });
    expect(push).toHaveBeenCalledWith(expect.stringContaining(`/student/radni-prostor/${ASSIGNMENT}/predaja/pregled`));
  });

  // Review #590, 1: before the deadline the server's not_open names no deadline and no rule on late submission.
  it("409 not_open before the deadline is one neutral line, without a deadline", async () => {
    submitWork.mockResolvedValue({ kind: "greska", code: "not_open" });
    const host = await mount({ timing: { kind: "open" } });
    await submit(host);
    expect(host.textContent).toContain(t.late.forbiddenTitle);
    expect(host.textContent).toContain(t.late.notOpen);
    expect(host.textContent).not.toContain("Rok je bio");
    expect(host.textContent).not.toContain(t.late.forbiddenMeta);
    expect(pageSubmit(host)).toBeUndefined();
    // The reason alone leaves open whether the work went through.
    expect(host.textContent).toContain(t.notOpenKept);
  });
});

describe("PR-9 an unknown outcome", () => {
  it("is one message, read again when the connection returns, and after the third read offers a problem report", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    readSubmissionState.mockResolvedValue({ kind: "nepoznato" });
    const host = await mount();
    await submit(host);
    expect(host.textContent).toContain(t.unknown);
    expect(host.textContent).toContain(t.unknownAlert);
    expect(host.textContent).toContain("Pokušaj 1 od 3.");
    expect(pageSubmit(host)).toBeUndefined();
    for (const n of [2, 3]) {
      await act(async () => { window.dispatchEvent(new Event("online")); });
      await settle();
      expect(host.textContent).toContain(`Pokušaj ${n} od 3.`);
    }
    expect(byText(host, "Prijavi problem")).toBeUndefined();
    await act(async () => { byText(host, t.check)?.click(); });
    await settle();
    expect(readSubmissionState).toHaveBeenCalledTimes(3);
    expect(host.textContent).toContain(t.gaveUp);
    expect(host.textContent).toContain(t.reportMeta);
    expect(byText(host, "Prijavi problem")).toBeDefined();
    // Review #590, 5: after the third read no check is offered that would do nothing.
    expect(byText(host, t.check)).toBeUndefined();
    expect(byText(host, t.checking)).toBeUndefined();
    expect(pageSubmit(host)).toBeUndefined();
  });

  it("reads the state by itself after 10 s, and a server with no submission opens 'Predaj rad' again", async () => {
    submitWork.mockResolvedValue({ kind: "nepoznato" });
    readSubmissionState.mockResolvedValue({ kind: "none" });
    const host = await mount();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await openDialog(host);
    await act(async () => { dialogSubmit()?.click(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(50); });
    expect(host.textContent).toContain(t.unknown);
    expect(readSubmissionState).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(readSubmissionState).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain(t.notRecorded);
    expect(pageSubmit(host)).toBeDefined();
    const sent = submitWork.mock.calls[0]![0];
    expect(sent.attemptId).toBeDefined();
    expect(readSubmissionState.mock.calls[0]![2]).toBe(sent.attemptId);
    await openDialog(host);
    await act(async () => { dialogSubmit()?.click(); });
    expect(submitWork).toHaveBeenCalledTimes(2);
    expect(submitWork.mock.calls[1]![0]).toEqual(sent);
  });
});

it("AR2.1-06/10/14 keeps P2 waiting while a late P1 arrives for the same revision", async () => {
  const actual = await vi.importActual<typeof import("../../../../../../../src/client/submission")>("../../../../../../../src/client/submission");
  const recorded = (vectors as readonly { route: string; name: string; response: { body: unknown } }[])
    .find((vector) => vector.route === "submission.submit-fourth.post" && vector.name === "submitted");
  const { receipt: p1 } = recorded!.response.body as { receipt: SubmissionReceipt };
  const { assignmentId, documentId, revision } = p1.payload;
  work = { ...initialWork, documentId, revision };
  const earlier = "aaaaaaaa-0000-4000-8000-000000000001";
  // A second wire shape for the decoder. The server verifies signatures, not this component.
  const requestedAt = "2026-12-20T21:15:05.123456Z";
  const p2 = { ...p1, payload: { ...p1.payload, submissionId: "5b0c3e2a-7d14-4f6b-9a8e-1c2d3e4f5a02",
    requestedAt, signedAt: "2026-12-20T21:15:06.004321Z" } };
  const old = { ok: true as const, status: 200, attemptId: earlier, body: { state: "potvrdeno", receipt: p1 } };
  expect(await actual.readSubmissionState(async () => old, assignmentId, earlier)).toEqual({ kind: "potvrdeno", receipt: p1 });
  let deliver!: (response: typeof old) => void;
  const delayed = new Promise<typeof old>((resolve) => { deliver = resolve; });
  submitWork.mockResolvedValue({ kind: "stanje", revision, state: { kind: "ceka", revision, requestedAt } });
  const host = await mount();
  await submit(host);
  const sent = submitWork.mock.calls[0]![0] as SubmitInput;
  expect(sent.attemptId).toBeDefined();
  expect(sent.attemptId).not.toBe(earlier);
  const wire = vi.fn().mockReturnValueOnce(delayed).mockResolvedValueOnce({
    ok: true, status: 200, attemptId: sent.attemptId, body: { state: "potvrdeno", receipt: p2 },
  });
  readSubmissionState.mockImplementation((_local: unknown, id: string, expected: string) =>
    actual.readSubmissionState(wire, id, expected));
  const check = async () => {
    await act(async () => { byText(host, t.check)?.click(); });
    await settle();
  };
  await check();
  expect(host.textContent).toContain(t.waiting);
  expect(host.textContent).not.toContain(t.openReceipt);
  expect(pageSubmit(host)).toBeUndefined();
  expect(push).not.toHaveBeenCalled();
  expect(readSubmissionState.mock.calls[0]![2]).toBe(sent.attemptId);
  await act(async () => { deliver(old); });
  await settle();
  expect(push).not.toHaveBeenCalled();
  expect(host.textContent).toContain(t.unknown);
  expect(host.textContent).not.toContain(t.openReceipt);
  expect(pageSubmit(host)).toBeUndefined();
  await check();
  expect(push).toHaveBeenCalledWith(expect.stringContaining("/predaja/potvrda"));
  expect(submitWork).toHaveBeenCalledTimes(1);
});

it("AR2.1-06/11 preserves the newer journal while waiting for the matching v4 receipt", async () => {
  const actual = await vi.importActual<typeof import("../../../../../../../src/client/submission")>("../../../../../../../src/client/submission");
  const issued = (vectors as readonly { route: string; name: string; response: { body: unknown } }[])
    .find((v) => v.route === "student.submission-unconfirmed-receipt.get" && v.name === "issued");
  const { receipt } = issued!.response.body as { receipt: { payload: { assignmentId: string; documentId: string; revision: number; requestedAt: string } } };
  const { assignmentId, documentId, revision, requestedAt } = receipt.payload;
  work = { ...initialWork, documentId, revision };
  const options = { indexedDB: new IDBFactory(), IDBKeyRange };
  const scope = "a".repeat(64);
  const journal = new AtomicDexieJournal(scope, options);
  const pending = { state: "ceka", revision, requestedAt };
  draftMark.mockImplementation(async (id) => {
    const row = await journal.read(id);
    return { scope, session: "test-session", held: row.pending.length !== 0, sequence: row.meta?.localSeq ?? null };
  });
  submitWork.mockResolvedValue({ kind: "stanje", revision, state: { kind: "ceka", revision, requestedAt } });
  try {
    const host = await mount({ assignmentId, gate: NOT_REQUIRED });
    await openDialog(host);
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(dialogSubmit()).toBeDefined();
    });
    await act(async () => { dialogSubmit()!.click(); });
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(host.textContent).toContain(t.waiting);
    });
    const sent = submitWork.mock.calls[0]![0] as SubmitInput;
    expect(sent.attemptId).toBeDefined();
    const id = "bbbbbbbb-0000-4000-8000-000000000001";
    const createdAt = "2026-11-02T10:58:01.000Z";
    const document = { ...emptyDocument(() => id), nodes: [paragraphNode(newNodeId(() => id), [textNode("Neposlani nacrt R2.")])] };
    await journal.saveLocal(documentId, {
      kind: "REPLACE_DOCUMENT", clientTransactionId: "ar2-1-11-r2", baseRevision: revision, createdAt, document,
    }, createdAt, 0);
    const before = await journal.read(documentId);
    expect(before.pending).toHaveLength(1);
    readSubmissionState.mockImplementation((_local: unknown, assignment: string, expected: string) =>
      actual.readSubmissionState(async () => ({ ok: true, status: 200, attemptId: sent.attemptId!, body: pending }), assignment, expected));
    const key = actual.SUBMISSION_ATTEMPT_HEADER;
    const fetchReceipt = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ receipt: null }))
      .mockResolvedValueOnce(Response.json({ receipt }, { headers: { [key]: id } }))
      .mockResolvedValueOnce(Response.json({ receipt }, { headers: { [key]: sent.attemptId! } }));
    vi.stubGlobal("fetch", fetchReceipt);
    for (let i = 0; i < 3; i++) {
      await act(async () => { byText(host, t.check)?.click(); });
      await settle();
      expect(fetchReceipt).toHaveBeenCalledTimes(i + 1);
      const [url, init] = fetchReceipt.mock.calls[i]!;
      expect(String(url)).toContain(`/student/assignments/${assignmentId}/submission/unconfirmed-receipt`);
      expect(new Headers(init?.headers).get(key)).toBe(sent.attemptId);
      expect(push).not.toHaveBeenCalled();
      expect(pageSubmit(host)).toBeUndefined();
      expect(await journal.read(documentId)).toEqual(before);
      if (i < 2) {
        expect(host.textContent).toContain(t.waiting);
        expect(host.textContent).not.toContain(t.openReceipt);
      }
    }
    expect(host.textContent).toContain(t.earlierReceipt(revision));
    expect(host.textContent).toContain(t.openReceipt);
    expect(submitWork).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    journal.close();
  }
});

// AR2.1-13: the server's receipt is valid for R1 even when this device has moved to an unsent R2.
it.each([
  { channel: "POST", beforePost: false },
  { channel: "GET", beforePost: false },
  { channel: "POST", beforePost: true },
] as const)("AR2.1-13 keeps the newer draft on $channel (written before POST: $beforePost)", async ({ channel, beforePost }) => {
  const recorded = (vectors as readonly { route: string; name: string; response: { body: unknown } }[])
    .find((vector) => vector.route === "submission.submit-fourth.post" && vector.name === "submitted");
  const { receipt } = recorded!.response.body as { receipt: SubmissionReceipt };
  const { documentId, revision } = receipt.payload;
  expect(receipt.payload.assignmentId).toBe(ASSIGNMENT);
  work = { ...initialWork, documentId, revision };

  const actual = await vi.importActual<typeof import("../../../../../../../src/client/submission")>("../../../../../../../src/client/submission");
  const options = { indexedDB: new IDBFactory(), IDBKeyRange };
  const scope = "a".repeat(64);
  const writer = new AtomicDexieJournal(scope, options);
  let releaseResponse!: (value: void) => void;
  const release = new Promise<void>((resolve) => { releaseResponse = resolve; });
  const outcome = vi.fn();
  let attemptId: string | null = null;
  const request = vi.fn(async (_url: unknown, init?: RequestInit) => {
    attemptId = new Headers(init?.headers).get(actual.SUBMISSION_ATTEMPT_HEADER);
    if (channel === "GET") throw new TypeError("response lost after recording");
    await release;
    return Response.json(recorded!.response.body, { headers: { [actual.SUBMISSION_ATTEMPT_HEADER]: attemptId! } });
  });
  submitWork.mockImplementation(async (input: SubmitInput) => {
    const answer = await actual.submitWork(input, { api: { fetchImpl: request } });
    outcome(answer);
    return answer;
  });
  const replyToGet = vi.fn(async () => {
    await release;
    return { ok: true as const, status: 200, attemptId, body: { state: "potvrdeno", receipt } };
  });
  readSubmissionState.mockImplementation(async (_local: unknown, assignmentId: string, expected: string) => {
    expect(expected).toBe(attemptId);
    const answer = await actual.readSubmissionState(replyToGet, assignmentId, expected);
    outcome(answer);
    return answer;
  });

  const nodeId = "aaaaaaaa-0000-4000-8000-000000000001";
  const text = "Noviji neposlani nacrt R2.";
  const document = { ...emptyDocument(() => nodeId), nodes: [paragraphNode(newNodeId(() => nodeId), [textNode(text)])] };
  const createdAt = "2026-12-20T21:15:00.000Z";
  const writeR2 = () => writer.saveLocal(documentId, {
    kind: "REPLACE_DOCUMENT", clientTransactionId: "ar2-1-13-r2",
    baseRevision: revision, createdAt, document,
  }, createdAt, 0);
  draftMark.mockImplementation(async (id) => {
    const { pending, meta } = await writer.read(id);
    return { scope, session: "test-session", held: pending.length !== 0, sequence: meta?.localSeq ?? null };
  });

  try {
    expect((await writer.read(documentId)).pending).toEqual([]);
    const host = await mount();
    await openDialog(host);
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(dialogSubmit()).toBeDefined();
    });
    let lateWrite: ReturnType<typeof writeR2> | undefined;
    if (beforePost) {
      // The confirmation's hold read saw no R2. Queue R2 before it returns,
      // which leaves the later pre-POST window exposed in the old code.
      hasNewer.mockImplementationOnce(async (id) => {
        const { pending } = await writer.read(id);
        lateWrite = writeR2();
        await lateWrite;
        return pending.length > 0;
      });
    }
    await act(async () => { dialogSubmit()?.click(); });
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(submitWork).toHaveBeenCalledTimes(1);
    });
    await settle();
    expect(submitWork.mock.calls[0]?.[0]).toEqual({ assignmentId: ASSIGNMENT, documentId, revision, attemptId: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/) });
    expect(request).toHaveBeenCalledTimes(1);
    if (channel === "GET") expect(host.textContent).toContain(t.unknown);
    expect(push).not.toHaveBeenCalled();

    if (beforePost) expect(lateWrite).toBeDefined();
    const save = await (lateWrite ?? writeR2());
    expect((await writer.read(documentId)).pending).toEqual([save.pending]);
    if (channel === "GET") {
      const check = byText(host, t.check);
      expect(check).toBeDefined();
      await act(async () => { check!.click(); });
      expect(replyToGet).toHaveBeenCalledTimes(1);
    }
    await act(async () => { releaseResponse(); });
    await settle();
    expect(outcome).toHaveBeenLastCalledWith({
      kind: channel === "POST" ? "predano" : "potvrdeno", receipt,
    });

    const reopened = new AtomicDexieJournal(scope, options);
    try {
      expect(await reopened.read(documentId)).toMatchObject({
        snapshot: save.snapshot, pending: [save.pending], meta: save.meta,
      });
    } finally {
      reopened.close();
    }
    expect(request).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalledWith(expect.stringContaining("/predaja/potvrda"));
    expect(host.textContent).toContain(t.earlierReceipt(revision));
    expect(pageSubmit(host)).toBeUndefined();
    expect([...host.querySelectorAll("a")].find((link) => link.textContent === t.openReceipt)?.href)
      .toContain("/predaja/potvrda");
  } finally {
    releaseResponse();
    writer.close();
  }
});
