// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { readArchive, type ArchiveWork } from "../../../../../../../src/client/student-archive";
import { RetentionNotice } from "./RetentionNotice";
import { submitText } from "./messages.hr";

vi.mock("../../../../../../../src/client/student-archive", () => ({ readArchive: vi.fn() }));

const t = submitText.retention;
const sample: ArchiveWork = {
  workId: "work", assignmentId: "assignment", assignmentTitle: "Tema", courseId: "course",
  courseName: "Kolegij", academicYear: "2026/2027", submissions: [], deletesOn: "2028-02-29",
};

it("reads only on demand, matches both identifiers, and distinguishes missing, undecided and scheduled dates", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const api = vi.mocked(readArchive);
  await act(async () => root.render(h(RetentionNotice, { assignmentId: sample.assignmentId, documentId: sample.workId })));
  const fold = host.querySelector("details")!;
  const toggle = async (open: boolean) => act(async () => {
    fold.open = open;
    fold.dispatchEvent(new Event("toggle"));
  });
  expect(api).not.toHaveBeenCalled();
  expect(fold.textContent).toContain(t.partial);
  expect(fold.textContent).toContain(t.versions);
  for (const [result, line] of [
    [{ kind: "denied" }, t.unavailable],
    [{ kind: "unavailable" }, t.unavailable],
    [{ kind: "ok", works: [{ ...sample, workId: "other" }, { ...sample, assignmentId: "other" }] }, t.unavailable],
    [{ kind: "ok", works: [{ ...sample, deletesOn: "2027-02-29" }] }, t.unavailable],
    [{ kind: "ok", works: [{ ...sample, deletesOn: null }] }, t.undecided],
    [{ kind: "ok", works: [sample] }, t.scheduled("29. 2. 2028.")],
  ] as const) {
    api.mockResolvedValueOnce(result);
    await toggle(true);
    expect(fold.querySelector('[role="status"]')?.textContent).toBe(line);
    await toggle(false);
    expect(fold.querySelector('[role="status"]')).toBeNull();
  }
  await act(async () => root.unmount());
});
