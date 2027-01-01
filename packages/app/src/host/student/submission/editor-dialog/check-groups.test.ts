// @vitest-environment jsdom
// ED-STUD-PRIJE-PREDAJE: what blocks the submission and what is only advice stand in separate, named groups
// with different icons. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { readDeclarationGate } from "../../../../../../../src/client/declaration.ts";
import { createStepPorts } from "../declaration/step-ports";
import { ASSIGNMENT, CONFIRMED } from "../summary/declaration-gate.fixture";
import { checkGroups } from "./check-groups.hr";
import SubmitDialog from "./SubmitDialog";

const router = { push: vi.fn() };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => false }));
vi.mock("../submit/local-hold", () => ({ deviceHasNewer: async () => false, deviceText: async () => ({ kind: "clear" }), sendLatestFromDevice: async () => null }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: 2, nodes: [{ children: [{ text: "Ogledni tekst rada." }] }] }),
}));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; window.sessionStorage.clear(); });

it("blockers and advice stand in separate groups with different icons", async () => {
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify(CONFIRMED), { headers: { "content-type": "application/json" } });
  const call = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(SubmitDialog, {
      assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-20T10:00:00.000Z",
      timing: { kind: "open" }, open: true, onClose: vi.fn(), declarationGate: (id: string) => readDeclarationGate(call, id),
      ports: createStepPorts(call), attachedConversations: async () => null, sessionMark: async () => null,
      checks: { places: ["Uvod"], advice: [], lengthPos: { low: 42, high: 7 } },
      readRequirements: async () => ({ kind: "ready" as const, wordRange: null }),
    }));
  });
  await act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });

  const group = (name: string) => [...document.querySelectorAll('[role="group"]')]
    .find((g) => document.getElementById(g.getAttribute("aria-labelledby") ?? "")?.textContent === name)!;
  const severities = (name: string) => new Set([...group(name).querySelectorAll("[data-severity]")].map((r) => r.getAttribute("data-severity")));
  expect(severities(checkGroups.block)).toEqual(new Set(["block"]));
  expect(severities(checkGroups.warn)).toEqual(new Set(["warn"]));
  const icon = (name: string) => group(name).querySelector("[data-severity] svg")!.innerHTML;
  expect(icon(checkGroups.block)).not.toBe(icon(checkGroups.warn));
});
