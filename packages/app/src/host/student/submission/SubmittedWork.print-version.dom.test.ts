// @vitest-environment jsdom
// A submitted work of print version 1, 2, 3 or none is drawn the same; an unknown version is told. Invented data only.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

const answer = vi.hoisted(() => ({ style: vi.fn() }));
vi.mock("../../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createApi: () => async (route: string) => route === "student.work-team.get" || route === "student.work-team-document.get"
    ? { ok: true, status: 200, body: { state: "disabled" } }
    : route === "student.text-check-config.get" ? { ok: false, status: 503 }
    : { ok: true, status: 200, body: { revision: 1, document: JSON.stringify({ nodes: [{ type: "paragraph", id: "a", children: [{ type: "text", text: "Ogledni predani tekst", marks: [] }] }] }) } },
}));
vi.mock("../../shared/submission-styles", () => ({ readStudentSubmissionStyle: answer.style }));

import { submissionStyleHr } from "../../shared/submission-style/messages.hr";
import { SubmittedWork } from "./SubmittedWork";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function page(printVersion?: number): Promise<string> {
  answer.style.mockResolvedValue({ kind: "ready", citationStyle: "apa", ...(printVersion === undefined ? {} : { printVersion }) });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => { root.render(h(SubmittedWork, { assignmentId: "ogledni-zadatak", submissionId: "ogledna-predaja", documentId: "ogledni-rad", revision: 1 })); });
  await act(async () => {});
  const drawn = host.innerHTML;
  act(() => root.unmount());
  return drawn;
}

it("draws versions 1, 2 and 3 exactly as a submission without a version, and tells a newer one", async () => {
  const plain = await page();
  expect(plain).toContain("Ogledni predani tekst");
  expect(plain).not.toContain(submissionStyleHr.unknownPrint);
  for (const version of [1, 2, 3]) expect(await page(version)).toBe(plain);
  expect(await page(4)).toContain(submissionStyleHr.unknownPrint);
});
