// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { RevisionReview } from "./RevisionReview";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));
vi.mock("@/client/comments", () => ({ listComments: async () => ({ kind: "ok", threads: [] }) }));
vi.mock("@/client/revision-due", () => ({ readRevisionDue: async () => ({ kind: "ready", returned: { round: 2 } }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  api.mockReset();
});

const render = (documentId: string) => act(async () => {
  root.render(h(RevisionReview, { work: { documentId, revision: 6 }, assignmentId: "test" }));
});

it("moves to the next unresolved instruction and clears the review when switching work", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const items = [[], [{ kind: "response", state: "kept" }], [{ kind: "decision", state: "accepted" }],
    [{ kind: "decision", state: "returned", text: "Provjerite izvor." }]]
    .map((steps, index) => ({ id: String(index), position: index + 1, text: "Stavka " + (index + 1), steps }));
  api.mockResolvedValueOnce({ ok: true, body: { plans: [{ revision: 4, items }] } });
  await render("prvi");
  expect(host.textContent).toContain("Prihvaćeno 1 od 4");
  const section = host.querySelector("details")!;
  expect(section.querySelector("summary")?.textContent).toContain("Za doradu");
  act(() => { section.open = true; section.dispatchEvent(new Event("toggle")); });
  expect(section.querySelectorAll("li")).toHaveLength(2);
  expect(section.textContent).toContain("Bez odgovora");
  act(() => section.querySelector("button")!.click());
  expect(document.activeElement?.textContent).toContain("Vraćeno na doradu");
  expect(document.activeElement?.textContent).toContain("Provjerite izvor.");
  expect(api).toHaveBeenCalledTimes(1);
  api.mockResolvedValueOnce({ ok: false });
  await render("drugi");
  expect(host.textContent).not.toContain("Provjerite izvor.");
  expect(host.textContent).toContain("Plan dorade nije dostupan.");
});
