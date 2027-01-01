// @vitest-environment jsdom
// OC-311: the summary card holds the deadline, the length and the criteria together. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { summaryText as t } from "./messages.hr";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));
const { default: NoticeSummary } = await import("./NoticeSummary");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const view = { assignmentId: "11111111-1111-4111-8111-111111111111", dueAt: "2099-01-01T00:00:00.000Z", wordMin: 1000, wordMax: 2000, aiPurposes: [] };
const levels = [{ label: "Slabo", descriptor: "" }, { label: "Dobro", descriptor: "" }, { label: "Odlično", descriptor: "" }];

async function card(answer: unknown) {
  api.mockResolvedValueOnce(answer);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => { root.render(h(NoticeSummary, { view })); });
  const html = { text: host.textContent ?? "", criteria: host.querySelector("[data-testid=summary-criteria]")?.textContent };
  act(() => root.unmount());
  return html;
}

it("shows the deadline, the length and the criteria names on one card", async () => {
  const body = { version: 1, criteria: [{ id: "a", title: "Struktura", levels }, { id: "b", title: "Tema", levels }] };
  const shown = await card({ ok: true, status: 200, body });
  expect(shown.text).toContain("Rok:");
  expect(shown.text).toContain("Opseg:");
  expect(shown.criteria).toBe(`${t.criteria} Struktura, Tema`);
});

it("says when the criteria cannot be read", async () => {
  expect((await card({ ok: false, status: 503, code: "unavailable" })).criteria).toBe(`${t.criteria} ${t.criteriaUnavailable}`);
});
