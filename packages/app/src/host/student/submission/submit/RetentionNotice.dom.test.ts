// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { readArchive, type ArchiveWork } from "../../../../../../../src/client/student-archive";
import { readWorkRetention, type WorkRetention } from "../../../../../../../src/client/work-retention";
import { askWorkVersions } from "../../../../../../../src/client/work-versions";
import { RetentionNotice } from "./RetentionNotice";
import { submitText } from "./messages.hr";

vi.mock("../../../../../../../src/client/student-archive", () => ({ readArchive: vi.fn() }));
vi.mock("../../../../../../../src/client/work-retention", () => ({ readWorkRetention: vi.fn() }));
vi.mock("../../../../../../../src/client/work-versions", () => ({ askWorkVersions: vi.fn() }));

const t = submitText.retention;
const sample: ArchiveWork = {
  workId: "work", assignmentId: "assignment", assignmentTitle: "Tema", courseId: "course",
  courseName: "Kolegij", academicYear: "2026/2027", submissions: [], deletesOn: "2028-02-29",
};

// One page of the version list with `n` revisions, newest first.
const page = (n: number, next: number | null, newest = n) => ({
  ok: true, status: 200,
  body: { versions: Array.from({ length: n }, (_, i) => ({ kind: "checkpoint", revision: newest - i, savedMinute: "2026-11-30T09:15:00.000Z" })), nextBeforeRevision: next },
}) as unknown as Awaited<ReturnType<typeof askWorkVersions>>;
beforeEach(() => { vi.mocked(askWorkVersions).mockReset().mockResolvedValue(page(0, null)); });

it("reads only on demand, matches both identifiers, and distinguishes missing, undecided and scheduled dates", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const api = vi.mocked(readArchive);
  const rule = vi.mocked(readWorkRetention).mockResolvedValue(null);
  await act(async () => root.render(h(RetentionNotice, { assignmentId: sample.assignmentId, documentId: sample.workId })));
  const fold = host.querySelector("details")!;
  const toggle = async (open: boolean) => act(async () => {
    fold.open = open;
    fold.dispatchEvent(new Event("toggle"));
  });
  expect(api).not.toHaveBeenCalled();
  expect(rule).not.toHaveBeenCalled();
  expect(fold.textContent).toContain(t.partial);
  expect(fold.textContent).toContain(t.versions);
  expect(fold.textContent).toContain("Arhiva ne navodi koliko će se verzija čuvati");
  expect(fold.textContent).toContain("koliko se dugo čuvaju podaci o vremenu pojedinih promjena");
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
    expect([...fold.querySelectorAll('[role="status"]')].map(p => p.textContent)).toEqual([t.missing, line]);
    await toggle(false);
    expect(fold.querySelector('[role="status"]')).toBeNull();
  }
  await act(async () => root.unmount());
});

const source = { state: "bound", listName: "Ogledni popis", listMark: "8.1.3.3" } as const;

async function show() {
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = async (documentId: string) => act(async () => root.render(h(RetentionNotice, { assignmentId: sample.assignmentId, documentId })));
  const toggle = async (open: boolean) => act(async () => {
    const fold = host.querySelector("details")!;
    fold.open = open;
    fold.dispatchEvent(new Event("toggle"));
  });
  await render(sample.workId);
  return { host, render, toggle, close: () => act(async () => root.unmount()) };
}

it("separates the rule of the last submission from an absent archive date and a future submission", async () => {
  vi.mocked(readArchive).mockResolvedValue({ kind: "ok", works: [{ ...sample, deletesOn: null }] });
  const { host, toggle, close } = await show();
  for (const [rule, words] of [
    [{ state: "not_submitted" }, t.notSubmitted],
    [{ state: "not_set" }, t.notSet],
    [{ ...source, kind: "permanent" }, t.permanent],
    [{ ...source, kind: "until_graduation" }, t.until_graduation],
    [{ ...source, kind: "until_academic_year_end" }, t.until_academic_year_end],
    [{ ...source, kind: "years", years: 1, starts: "created" }, "1 godinu. " + t.starts.created],
    [{ ...source, kind: "years", years: 2, starts: "closed" }, "2 godine. " + t.starts.closed],
    [{ ...source, kind: "years", years: 15, starts: "not_stated" }, "15 godina. " + t.starts.not_stated],
  ] as const) {
    vi.mocked(readWorkRetention).mockResolvedValueOnce(rule);
    await toggle(true);
    expect(readWorkRetention).toHaveBeenLastCalledWith(sample.workId);
    expect(host.textContent).toContain(words);
    expect(host.textContent).toContain(t.undecided);
    expect(host.textContent?.includes(t.next)).toBe(rule.state !== "not_submitted");
    for (const text of [t.previous, source.listName, source.listMark, t.noDeletion])
      expect(host.textContent?.includes(text)).toBe(rule.state === "bound");
    await toggle(false);
  }
  await close();
});

it("discards a late reply on work change and keeps a rule readable if the archive fails", async () => {
  let resolve!: (rule: WorkRetention) => void;
  const late = new Promise<WorkRetention>(done => { resolve = done; });
  vi.mocked(readWorkRetention).mockClear().mockReturnValueOnce(late)
    .mockResolvedValueOnce({ ...source, kind: "permanent", listMark: null });
  vi.mocked(readArchive).mockResolvedValue({ kind: "unavailable" });
  const { host, render, toggle, close } = await show();
  await toggle(true);
  expect(host.textContent).toContain(t.checking);
  await render("another");
  expect(host.querySelector("details")?.open).toBe(false);
  expect(readWorkRetention).toHaveBeenCalledTimes(1);
  await toggle(true);
  await act(async () => resolve({ ...source, listName: "Drugi popis", kind: "until_graduation" }));
  expect(readWorkRetention).toHaveBeenLastCalledWith("another");
  expect(host.textContent).toContain(t.list(source.listName, null));
  expect(host.textContent).not.toContain("Drugi popis");
  expect(host.textContent).toContain(t.unavailable);
  await close();
});

it("says how many saved versions there are, counted over all pages, beside the planned day of deletion of the work (R-49)", async () => {
  vi.mocked(readWorkRetention).mockResolvedValue({ ...source, kind: "years", years: 5, starts: "created" });
  vi.mocked(readArchive).mockResolvedValue({ kind: "ok", works: [sample] });
  const versions = vi.mocked(askWorkVersions).mockResolvedValueOnce(page(50, 8, 57)).mockResolvedValueOnce(page(3, null, 7));
  const { host, toggle, close } = await show();
  expect(versions).not.toHaveBeenCalled();
  await toggle(true);
  expect(versions.mock.calls.map(call => [call[0], call[2]])).toEqual([[sample.workId, undefined], [sample.workId, 8]]);
  expect(host.textContent).toContain("Sačuvanih verzija ovog rada sada: 53.");
  expect(host.textContent).toContain("Rok čuvanja iznosi 5 godina.");
  expect(host.textContent).toContain("Arhiva navodi 29. 2. 2028. (UTC) kao planirani datum brisanja rada.");
  await close();
});

it("counts the versions when no day is set and says so, and never shows a part of the list as the number (R-49)", async () => {
  vi.mocked(readWorkRetention).mockResolvedValue({ state: "not_set" });
  vi.mocked(readArchive).mockResolvedValue({ kind: "ok", works: [{ ...sample, deletesOn: null }] });
  vi.mocked(askWorkVersions).mockResolvedValueOnce(page(2, null));
  const { host, toggle, close } = await show();
  await toggle(true);
  expect(host.textContent).toContain(t.count(2));
  expect(host.textContent).toContain(t.notSet);
  expect(host.textContent).toContain(t.undecided);
  await toggle(false);
  for (const answers of [
    [page(50, 8), { ok: false, status: 503 } as unknown as Awaited<ReturnType<typeof askWorkVersions>>],
    [page(50, 8), page(50, 8)],
  ]) {
    for (const answer of answers) vi.mocked(askWorkVersions).mockResolvedValueOnce(answer);
    await toggle(true);
    expect(host.textContent).toContain(t.countUnavailable);
    expect(host.textContent).not.toContain("sada: ");
    await toggle(false);
  }
  await close();
});

it("counts a revision listed both as a submission and as a checkpoint once (R-49)", async () => {
  vi.mocked(readWorkRetention).mockResolvedValue({ state: "not_set" });
  vi.mocked(readArchive).mockResolvedValue({ kind: "ok", works: [sample] });
  const twice = page(2, null);
  if (twice.ok) twice.body.versions.push({ kind: "submission", revision: 2, savedMinute: null, afterDeadline: null });
  vi.mocked(askWorkVersions).mockResolvedValueOnce(twice);
  const { host, toggle, close } = await show();
  await toggle(true);
  expect(host.textContent).toContain(t.count(2));
  await close();
});
