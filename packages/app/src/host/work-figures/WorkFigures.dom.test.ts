// @vitest-environment jsdom
// How the submitted work came about, as the student sees it: the teacher's own figures, without a link to the teacher's page.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const summaryRead = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (operation: string, input: { body?: { documentId?: string } }) =>
    operation === "projection.process-summary.post" ? summaryRead(input.body?.documentId) : { ok: false, status: 404, code: "not_found" },
}));

import { SubmittedFigures } from "./WorkFigures";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const summary = (characters: number) => ({ ok: true, status: 200, body: {
  sessions: { count: 0, items: [] }, gaps: { items: [] }, recordState: "complete",
  pastes: { listedAboveCharacters: 200, listed: [{ at: { from: "2026-12-10T10:00:00.000Z", to: "2026-12-10T10:00:00.000Z" }, characters }], smallerCount: 0 },
} });

let root: Root;
let host: HTMLDivElement;
const show = (documentId: string) => act(async () => root.render(createElement(SubmittedFigures, { documentId, assignmentId: "zadatak-1", submittedAt: "2026-12-11T13:32:00Z", replayHref: "/reprodukcija" })));

beforeEach(() => {
  vi.resetAllMocks();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("how the submitted work came about", () => {
  it("reads the submitted document and shows its figures, the replay and no page of the teacher's", async () => {
    summaryRead.mockResolvedValue(summary(431));
    await show("rad-1");
    expect(summaryRead.mock.calls).toEqual([["rad-1"]]);
    expect(host.querySelector('section[aria-label="Činjenice o radu"]')!.textContent).toContain("431");
    expect([...host.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/reprodukcija?iz=submitted&mjesto=2026-12-10T10%3A00%3A00.000Z", "/reprodukcija"]);
  });

  it("says that the figures are not available instead of showing none", async () => {
    summaryRead.mockResolvedValue({ ok: false, status: 503, code: "unavailable" });
    await show("rad-1");
    // Origin, versions, sessions, submission and inserts: each part says so for itself.
    expect(host.textContent!.split("Trenutačno nije dostupno.")).toHaveLength(6);
    expect(host.textContent).not.toContain("Još nema sesija.");
  });

  it("drops the figures of the previous work while the next one is read", async () => {
    summaryRead.mockResolvedValueOnce(summary(431)).mockReturnValueOnce(new Promise(() => {}));
    await show("rad-1");
    await show("rad-2");
    expect(host.textContent).not.toContain("431");
  });
});
