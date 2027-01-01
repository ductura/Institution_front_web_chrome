// @vitest-environment jsdom
// F4-STU-R10: a submitted work says when it was submitted (from the signed receipt), not a bare "read only".
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { messagesHr } from "../../../../../src/lib/i18n/messages.hr.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const answer: { receipt: unknown } = { receipt: { kind: "potvrdeno", receipt: { payload: { requestedAt: "2026-11-08T21:30:00.000Z", documentId: "doc-1", submissionId: "predaja-1", revision: 1 } } } };

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), notFound: () => { throw new Error("notFound"); } }));
vi.mock("../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  browserTransport: async () => new Response("{}"),
  goToSignIn: () => {},
  createApi: () => async (op: string) => {
    if (op === "student.assignments.get") {
      return { ok: true, status: 200, body: { courses: [{ name: "Kolegij A", assignments: [{ id: ID, title: "Esej", dueAt: "2026-12-01T10:00:00Z", noticeFirst: false }] }] } };
    }
    if (op === "student.assignment-work.get") return { ok: true, status: 200, body: { assignments: [{ assignmentId: ID, workState: "submitted" }] } };
    return { ok: false, status: 404, code: "not_found" };
  },
}));
vi.mock("../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts", () => ({ readSubmittedWork: async () => answer.receipt }));
vi.mock("../../../../../src/components/editor/mentor/work-state/ReadOnlyMentor.tsx", () => ({ ReadOnlyMentor: () => null }));
vi.mock("./direct-edit-setting/DirectEditSetting", () => ({ DirectEditSettingHost: () => null }));
vi.mock("../editor/comments/CommentsHost", () => ({ CommentsHost: () => null }));
const submissionStyle = vi.hoisted(() => vi.fn(async () => ({ kind: "failed" })));
vi.mock("../shared/submission-styles", () => ({ readStudentSubmissionStyle: submissionStyle }));
vi.mock("./work/requirements", () => ({ readWordRange: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  // The submitted view now uses the same responsive frame as a live work.
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
});
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; });

async function open(view: "proof" | "readOnly" = "proof") {
  const { WorkEditorPage } = await import("./WorkEditorPage.tsx");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(createElement(WorkEditorPage, { assignmentId: ID })));
  // The loading frame already has a footer. Wait for the requested view itself.
  const ready = () => view === "proof"
    ? host!.querySelector("#rail .fr-proof") !== null
    : host!.querySelector("footer")?.textContent?.includes(messagesHr.workspace.readOnly) === true;
  for (let n = 0; n < 100 && !ready(); n += 1) await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(ready()).toBe(true);
  return host;
}

describe("WorkEditorPage, a submitted work", { timeout: 120000 }, () => {
  it("the screen says when it was submitted, also when the history cannot be read", async () => {
    const el = await open();
    const card = el.querySelector("#rail .fr-proof")?.textContent;
    expect(card).toContain("Rad je predan");
    expect(card).toContain("Zaključano");
    expect(card).toContain("8. studenoga 2026. u 22:30");
    expect(card).toContain("Ranije predaje trenutačno nije moguće učitati.");
    expect(el.querySelectorAll('[contenteditable="true"], [contenteditable="plaintext-only"]').length).toBe(0);
  });
  it("asks for the style of the submission on the receipt (D-332)", async () => {
    submissionStyle.mockClear();
    await open();
    expect(submissionStyle).toHaveBeenCalledWith(expect.anything(), ID, "predaja-1");
  });
  it("without a readable receipt the footer keeps the plain read-only chip", async () => {
    answer.receipt = { kind: "nepoznato" };
    const el = await open("readOnly");
    expect(el.querySelector("footer")?.textContent).not.toContain("Predano");
  });
});
