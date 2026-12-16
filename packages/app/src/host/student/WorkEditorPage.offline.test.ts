// @vitest-environment jsdom
// ED-OFFLINE-OTVORI: with no network at all, the page mounts the editor from the frame kept for this
// work only when the person this page confirmed is the person it was kept for; for anyone else, or
// nobody, the error card stays and the kept frame is forgotten. Invented people and works only.
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { claimDevice } from "../../../../../src/client/device-forget.ts";
import { notePagePerson } from "../../../../../src/client/page-person.ts";
import { observeSession } from "../../../../../src/client/session-marks.ts";
import { FRAME_KEY_PREFIX, rememberFrame, rememberOpen, type OfflineOpenDeps } from "../../../../../src/components/editor/offline-open.ts";

const ID = "11111111-1111-4111-8111-111111111111";
const ANA = "a".repeat(64);
const BOR = "b".repeat(64);
const SESSION = { tag: "izmisljena-sesija-ana-01", at: 1_000 };

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), notFound: () => { throw new Error("notFound"); } }));
vi.mock("../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  browserTransport: async () => { throw new TypeError("Failed to fetch"); },
  goToSignIn: () => {},
  // No network: every read of the page fails before the server answers.
  createApi: () => async () => { throw new TypeError("Failed to fetch"); },
}));
vi.mock("../../../../../src/components/editor/EditorPageWork.tsx", () => ({ default: ({ topBar, noticeAcknowledged }: { topBar?: unknown; noticeAcknowledged?: boolean }) => createElement("div", { "data-live": String(noticeAcknowledged) }, topBar as never, createElement("p", null, "TEKSTNI-UREDNIK")) }));
vi.mock("./work/requirements", () => ({ readWordRange: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

/** Ana opened this work online here earlier: the device is hers, her session is current, the work and its frame are kept. */
beforeEach(() => {
  localStorage.clear();
  claimDevice(ANA, localStorage);
  observeSession(localStorage, SESSION.tag, SESSION.at);
  const deps: OfflineOpenDeps = { store: localStorage, person: () => ANA, jar: null };
  rememberOpen(ID, { scope: ANA, documentId: "dokument-izmisljeni-1", session: SESSION, schemaVersion: 3 }, localStorage);
  rememberFrame(ID, {
    assignments: { courses: [{ id: "kolegij-1", name: "Izmišljeni kolegij", assignments: [{ id: ID, title: "Izmišljeni rad", dueAt: "2026-12-20T10:00:00Z", noticeFirst: false }] }] },
    work: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }, deps);
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = host = null;
  notePagePerson(null);
  localStorage.clear();
});

// The page module is large; import it once, outside the time of each test.
let Page: typeof import("./WorkEditorPage.tsx").WorkEditorPage;
beforeAll(async () => { ({ WorkEditorPage: Page } = await import("./WorkEditorPage.tsx")); }, 120_000);

async function open() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(createElement(Page, { assignmentId: ID })));
  for (let n = 0; n < 100 && !/TEKSTNI-UREDNIK|role="alert"/.test(host.innerHTML); n += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
  }
  return host;
}

describe("WorkEditorPage offline", { timeout: 30000 }, () => {
  it("the person it was kept for gets the editor, under the kept title", async () => {
    notePagePerson(ANA);
    const el = await open();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    expect(el.textContent).toContain("Izmišljeni rad");
    expect(el.querySelector("[data-student-replay]")).toBeNull();
    expect(el.querySelector("[data-live]")?.getAttribute("data-live")).toBe("false");
    expect(el.querySelector("[role='alert']")).toBeNull();
  });

  it("another person keeps the error card, and the kept frame is forgotten", async () => {
    notePagePerson(BOR);
    const el = await open();
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
    expect(el.querySelector("[role='alert']")).not.toBeNull();
    expect(localStorage.getItem(`${FRAME_KEY_PREFIX}${ID}`)).toBeNull();
  });

  it("a page that has confirmed nobody keeps the error card", async () => {
    const el = await open();
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
    expect(el.querySelector("[role='alert']")).not.toBeNull();
  });
});
