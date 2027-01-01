// @vitest-environment jsdom
// IDE-F3: a missing required section is named in step 3 and does not hold the submission.
// Invented text and rules only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import BeforeSubmitStep from "./BeforeSubmitStep";
import { ASSIGNMENT, CONFIRMED, gateServer } from "./declaration-gate.fixture";
import { checksText as c } from "./messages.hr";

const router = { push: vi.fn() };
const work = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../../../../../src/client/online-status.ts", () => ({ useOnline: () => true }));
vi.mock("../../../../../../../src/components/student/Submission.tsx", () => ({ readWork: (...a: unknown[]) => work(...a) }));
vi.mock("../../../../../../../src/client/process-summary.ts", () => ({ fetchProcessSummary: () => new Promise(() => undefined) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const RULES = { wordMin: null, wordMax: null, minSources: 0, requiredSections: ["Uvod", "Zaključak"], citationStyle: "fpzg", font: null, size: null, spacing: null };

let root: Root | null = null;
beforeEach(() => {
  router.push.mockReset();
  vi.stubGlobal("fetch", vi.fn((input: unknown) => String(input instanceof Request ? input.url : input).includes("format-rules")
    ? Promise.resolve(new Response(JSON.stringify(RULES), { status: 200, headers: { "content-type": "application/json" } }))
    : new Promise(() => undefined)));
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

it("names the missing section and still lets the student go on", async () => {
  work.mockResolvedValue({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [
    { type: "heading", level: 1, children: [{ text: "Uvod", marks: [] }] },
    { type: "paragraph", children: [{ text: "Izmišljeni odlomak o kompostu.", marks: [] }] },
  ] });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(h(BeforeSubmitStep, {
      assignmentId: ASSIGNMENT, stage: { kind: "open" }, hrefOf: (path: string) => path, workHref: "/student/radni-prostor/x",
      onSignIn: () => undefined, declarationGate: gateServer(() => CONFIRMED).read,
    }));
  });
  await act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });

  expect(host.textContent).toContain("Nedostaje: Zaključak.");
  const next = [...host.querySelectorAll("button")].find((b) => b.textContent === c.next)!;
  expect(next.hasAttribute("aria-disabled")).toBe(false);
  await act(async () => next.click());
  expect(router.push).toHaveBeenCalledTimes(1);
});
