// @vitest-environment jsdom
// P-D1 (FUN-VJEZBA-WEB vjezba-oznaka-editor): the header of the text editor shows "Probni" and its sentence
// only when the server says `isPractice: true` for this assignment; a regular assignment, a missing field and
// a failed read show nothing.
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const ID = "11111111-1111-4111-8111-111111111111";
const row: { extra: Record<string, unknown>; fail: boolean } = { extra: {}, fail: false };

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), notFound: () => { throw new Error("notFound"); } }));
vi.mock("../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  browserTransport: async () => new Response("{}"),
  goToSignIn: () => {},
  createApi: () => async (op: string) => {
    if (op === "student.assignments.get") {
      if (row.fail) return { ok: false, status: 500, code: "unexpected" };
      return { ok: true, status: 200, body: { courses: [{ name: "Kolegij A", assignments: [{ id: ID, title: "Vježba", dueAt: "2026-12-01T10:00:00Z", noticeFirst: false, ...row.extra }] }] } };
    }
    if (op === "student.assignment-work.get") return { ok: true, status: 200, body: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } };
    return { ok: false, status: 404, code: "not_found" };
  },
}));
vi.mock("../../../../../src/components/editor/EditorPageWork.tsx", () => ({ default: ({ topBar, headerNote }: { topBar?: unknown; headerNote?: unknown }) => createElement("div", null,
  createElement("header", null, topBar as never),
  createElement("div", { "data-editor-header-note": "" }, headerNote as never),
  createElement("p", null, "TEKSTNI-UREDNIK")) }));
vi.mock("./work/requirements", () => ({ readWordRange: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = null; row.extra = {}; row.fail = false; });

async function open() {
  const { WorkEditorPage } = await import("./WorkEditorPage.tsx");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(createElement(WorkEditorPage, { assignmentId: ID })));
  for (let n = 0; n < 100 && !/TEKSTNI-UREDNIK|trenutačno nije dostupan/.test(host.innerHTML); n += 1) await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  return host;
}

const SENTENCE = "Vježba: rad se ne ocjenjuje i ne izvozi u ISVU ni Merlin.";

describe("WorkEditorPage, practice mark", { timeout: 120000 }, () => {
  it("a practice assignment shows the badge and the sentence", async () => {
    row.extra = { isPractice: true };
    const el = await open();
    expect(el.querySelector("[data-practice-badge]")?.textContent).toContain("Probni");
    expect(el.querySelector("[data-editor-header-note] [data-practice-note]")?.textContent).toContain(SENTENCE);
    expect(el.querySelector("header [data-practice-note]")).toBeNull();
  });
  it("a regular assignment shows neither", async () => {
    row.extra = { isPractice: false };
    const el = await open();
    expect(el.innerHTML).toContain("TEKSTNI-UREDNIK");
    expect(el.querySelector("[data-practice-badge]")).toBeNull();
    expect(el.textContent).not.toContain(SENTENCE);
  });
  it("without the field there is no mark", async () => {
    const el = await open();
    expect(el.innerHTML).toContain("TEKSTNI-UREDNIK");
    expect(el.querySelector("[data-practice-badge]")).toBeNull();
    expect(el.textContent).not.toContain(SENTENCE);
  });
  it("a failed read shows no mark", async () => {
    row.fail = true;
    const el = await open();
    expect(el.querySelector("[data-practice-badge]")).toBeNull();
    expect(el.textContent).not.toContain(SENTENCE);
  });
});
