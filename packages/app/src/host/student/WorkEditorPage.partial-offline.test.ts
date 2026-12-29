// @vitest-environment jsdom
// The route decision is real. Only observe whether it selects the draft editor.
// No journal is opened here and this test makes no claim about later writes.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { WordRange } from "../../../../../src/client/submission.ts";
import { claimDevice } from "../../../../../src/client/device-forget.ts";
import { notePagePerson } from "../../../../../src/client/page-person.ts";
import { observeSession } from "../../../../../src/client/session-marks.ts";
import { FRAME_KEY_PREFIX, OPEN_KEY_PREFIX, rememberFrame, rememberOpen } from "../../../../../src/components/editor/offline-open.ts";

const id = "21111111-1111-4111-8111-111111111111";
const scope = "d".repeat(64);
const session = { tag: "synthetic-session-test-01", at: 1000 };
const rows = (noticeFirst: boolean) => [{ id, title: "Rad", dueAt: "2099-12-01T10:00:00Z", noticeFirst }];
const assignments = (noticeFirst: boolean) => ({
  courses: [{ id: "c1", name: "Kolegij", assignments: rows(noticeFirst) }],
});
const work = (workState: "in_progress" | "submitted") => ({ assignments: [{ assignmentId: id, workState }] });
const ok = (body: object) => ({ ok: true, status: 200, body });
const answers = new Map<string, object>();
const replace = vi.fn();
const signIn = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../src/client/api.ts", async (original) => ({
  ...await original<object>(),
  goToSignIn: (path: string) => signIn(path),
  createApi: () => async (op: string) => {
    const answer = answers.get(op);
    if (!answer) throw new TypeError("Failed to fetch");
    return answer;
  },
  browserTransport: async () => { throw new TypeError("Failed to fetch"); },
}));
vi.mock("../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts", () => ({
  readSubmittedWork: async () => ({ kind: "session-expired" }),
}));
const readRange = vi.fn(async (): Promise<WordRange> => null);
vi.mock("./work/requirements", () => ({ readWordRange: () => readRange() }));
vi.mock("../../../../../src/components/editor/EditorPageWork.tsx", () => ({
  default: ({ noticeAcknowledged, length }: { noticeAcknowledged: boolean; length: { range: WordRange } }) =>
    createElement("div", { "data-draft": String(noticeAcknowledged), "data-range": JSON.stringify(length.range) }),
}));

let Page: typeof import("./WorkEditorPage.tsx").WorkEditorPage;
let root: Root;
let host: HTMLElement;
beforeAll(async () => { ({ WorkEditorPage: Page } = await import("./WorkEditorPage.tsx")); }, 120_000);
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  claimDevice(scope, localStorage);
  notePagePerson(scope);
  observeSession(localStorage, session.tag, session.at);
  rememberOpen(id, { scope, documentId: "doc1", session, schemaVersion: 3 }, localStorage);
  rememberFrame(id, { assignments: assignments(false), work: work("in_progress") },
    { store: localStorage, person: () => scope, jar: null });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  answers.clear();
  readRange.mockReset();
  replace.mockClear();
  signIn.mockClear();
  notePagePerson(null);
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function open() {
  await act(async () => root.render(createElement(Page, { assignmentId: id })));
  return host.querySelector("[data-draft]")?.getAttribute("data-draft") ?? null;
}

function delayedRange() {
  let resolve!: (range: WordRange) => void;
  let reject!: (error: Error) => void;
  const pending = new Promise<WordRange>((accept, refuse) => { resolve = accept; reject = refuse; });
  readRange.mockReturnValueOnce(pending);
  return { resolve, reject };
}

it("opens a confirmed text draft before its word range and updates the same editor", async () => {
  const range = delayedRange();
  answers.set("student.assignments.get", ok(assignments(false)));
  answers.set("student.mentored-assignments.get", ok({ assignments: [] }));
  answers.set("student.assignment-work.get", ok(work("in_progress")));
  expect(await open()).toBe("true");
  const draft = host.querySelector("[data-draft]");
  expect(draft?.getAttribute("data-range")).toBe("null");
  const limits = { min: 100, max: 200 };
  await act(async () => range.resolve(limits));
  expect(host.querySelector("[data-draft]")).toBe(draft);
  expect(draft?.getAttribute("data-range")).toBe(JSON.stringify(limits));
  expect(readRange).toHaveBeenCalledOnce();
});

it("keeps the offline draft without publishing if the word range fails", async () => {
  const range = delayedRange();
  expect(await open()).toBe("false");
  const draft = host.querySelector("[data-draft]");
  await act(async () => range.reject(new Error("offline")));
  expect(host.querySelector("[data-draft]")).toBe(draft);
  expect(draft?.getAttribute("data-range")).toBe("null");
  expect(draft?.getAttribute("data-draft")).toBe("false");
});

it("redirects an expired session immediately and never opens a draft on a late range", async () => {
  const range = delayedRange();
  answers.set("student.assignment-work.get", { ok: false, status: 401, code: "session_expired" });
  expect(await open()).toBeNull();
  expect(signIn).toHaveBeenCalledOnce();
  expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).toBeNull();
  await act(async () => range.resolve({ min: 100, max: 200 }));
  expect(host.querySelector("[data-draft]")).toBeNull();
});

it("keeps a fully offline draft available without allowing live publication", async () => {
  expect(await open()).toBe("false");
});

it.each([{ noticeFirst: undefined }, { title: 7 }, { dueAt: null }, { workType: false }, { extendedDueAt: 12 }])(
  "does not mount an incomplete offline editor frame %j or discard its open record", async (invalid) => {
    const row = { ...rows(false)[0], ...invalid };
    const courses = [{ name: "Kolegij", assignments: [row] }];
    rememberFrame(id, { assignments: { courses }, work: work("in_progress") },
      { store: localStorage, person: () => scope, jar: null });
    expect(await open()).toBeNull();
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(localStorage.getItem(OPEN_KEY_PREFIX + id)).not.toBeNull();
  },
);

it("respects the fresh notice when the work read also succeeds", async () => {
  answers.set("student.assignments.get", ok(assignments(true)));
  answers.set("student.mentored-assignments.get", ok({ assignments: [] }));
  answers.set("student.assignment-work.get", ok(work("in_progress")));
  expect(await open()).toBeNull();
  expect(replace).toHaveBeenCalledWith(`/student/zadatak/${id}`);
});

it("does not select the cached draft after submission when the list is offline", async () => {
  answers.set("student.assignment-work.get", ok(work("submitted")));
  expect(await open()).toBeNull();
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).toBeNull();
  expect(localStorage.getItem(OPEN_KEY_PREFIX + id)).not.toBeNull();
  answers.clear();
  act(() => root.unmount());
  root = createRoot(host);
  expect(await open()).toBeNull();
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
});

it("does not select the cached draft over a current notice when the work read is offline", async () => {
  answers.set("student.assignments.get", ok(assignments(true)));
  answers.set("student.mentored-assignments.get", ok({ assignments: [] }));
  expect(await open()).toBeNull();
  expect(replace).toHaveBeenCalledWith(`/student/zadatak/${id}`);
  expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).toBeNull();
});

it("opens a mentored assignment when it is absent from the course list", async () => {
  answers.set("student.assignments.get", ok({ courses: [] }));
  answers.set("student.mentored-assignments.get", ok({ assignments: rows(false) }));
  answers.set("student.assignment-work.get", ok(work("in_progress")));
  expect(await open()).toBe("true");
});

it("respects a fresh mentor notice even when both other reads are offline", async () => {
  answers.set("student.mentored-assignments.get", ok({ assignments: rows(true) }));
  expect(await open()).toBeNull();
  expect(replace).toHaveBeenCalledWith(`/student/zadatak/${id}`);
});

it.each(["student.assignments.get", "student.mentored-assignments.get", "student.assignment-work.get"])(
  "respects a 401 from %s even with two offline reads", async (op) => {
    answers.set(op, { ok: false, status: 401, code: "session_expired" });
    expect(await open()).toBeNull();
    expect(signIn).toHaveBeenCalledOnce();
    // Navigation to sign-in can fail when the last connection drops.
    expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).toBeNull();
    expect(localStorage.getItem(OPEN_KEY_PREFIX + id)).not.toBeNull();
    answers.clear();
    act(() => root.unmount());
    root = createRoot(host);
    expect(await open()).toBeNull();
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
  },
);

it("forgets the frame if the session expires while reading the submission receipt", async () => {
  answers.set("student.assignments.get", ok(assignments(false)));
  answers.set("student.mentored-assignments.get", ok({ assignments: [] }));
  answers.set("student.assignment-work.get", ok(work("submitted")));
  expect(await open()).toBeNull();
  expect(signIn).toHaveBeenCalledOnce();
  expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).toBeNull();
  expect(localStorage.getItem(OPEN_KEY_PREFIX + id)).not.toBeNull();
});

it("forgets the stale frame after a mentor refusal even when courses fail and work is offline", async () => {
  answers.set("student.assignments.get", { ok: false, status: 503, code: "unavailable" });
  answers.set("student.mentored-assignments.get", { ok: false, status: 403, code: "forbidden" });
  expect(await open()).toBeNull();
  expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).toBeNull();
  expect(localStorage.getItem(OPEN_KEY_PREFIX + id)).not.toBeNull();
  answers.clear();
  act(() => root.unmount());
  root = createRoot(host);
  expect(await open()).toBeNull();
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
});

it("keeps the course sign-in redirect when mentorship also reports a refusal", async () => {
  answers.set("student.assignments.get", { ok: false, status: 401, code: "session_expired" });
  answers.set("student.mentored-assignments.get", { ok: false, status: 403, code: "forbidden" });
  expect(await open()).toBeNull();
  expect(signIn).toHaveBeenCalledOnce();
});

it("does not mistake a temporary server failure for a total outage or discard the draft", async () => {
  answers.set("student.assignment-work.get", { ok: false, status: 503, code: "unavailable" });
  expect(await open()).toBeNull();
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(localStorage.getItem(FRAME_KEY_PREFIX + id)).not.toBeNull();
  expect(localStorage.getItem(OPEN_KEY_PREFIX + id)).not.toBeNull();
});
