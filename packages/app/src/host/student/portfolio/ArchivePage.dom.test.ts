// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readWorkRetention, type WorkRetention } from "../../../../../../src/client/work-retention";
import { submitText } from "../submission/submit/messages.hr";
import type { ArchiveOutcome, ArchiveWork, OwnExportOutcome } from "../../../../../../src/client/student-archive";
import type { ListOutcome } from "../../../../../../src/client/student-data-export";
import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import ArchivePage, { type ArchiveDeps } from "./ArchivePage";
import { archiveText as t } from "./archive-messages.hr";

vi.mock("../../../../../../src/client/work-retention", () => ({ readWorkRetention: vi.fn() }));
vi.mock("../../editor/export/PdfExport", () => ({ default: () => createElement("p", { "data-pdf": "" }, "pdf") }));
vi.mock("../submission-package/SubmissionPackage", () => ({ default: () => createElement("p", { "data-package": "" }, "paket") }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "a0000000-0000-4000-8000-000000000001";
const C = "c0000000-0000-4000-8000-000000000001";
const E = "e0000000-0000-4000-8000-000000000001";
const TOKEN = "B".repeat(40) + "_-1";
const work = (over: Partial<ArchiveWork> = {}): ArchiveWork => ({
  workId: "rad-1", assignmentId: A, assignmentTitle: "Ogledni esej", courseId: C, courseName: "Ogledni kolegij", academicYear: "2025/2026",
  submissions: [{ submittedAt: "2026-01-10T09:00:00.000Z", afterDeadline: true, withdrawn: false }], deletesOn: "2027-03-15", ...over,
});
const ready = (exportId = E): ListOutcome => ({ kind: "ok", exports: [{ exportId, state: "ready", requestedAt: "2026-12-19T10:00:00.000Z", expiresAt: "2026-12-20T10:00:00.000Z" }] });

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function deps(over: Partial<ArchiveDeps> = {}): ArchiveDeps {
  return {
    archive: vi.fn(async (): Promise<ArchiveOutcome> => ({ kind: "ok", works: [work()] })),
    exports: vi.fn(async (): Promise<ListOutcome> => ({ kind: "ok", exports: [] })),
    request: vi.fn(async (): Promise<OwnExportOutcome> => ({ kind: "ok", exportId: E, token: TOKEN })),
    entry: vi.fn(async () => ({ kind: "entry" as const, raw: { submissionId: "s1", assignmentId: A, documentId: "d1", versionId: "s1", title: "Ogledni esej", submittedAt: "2026-01-10T09:00:00.000Z", courseEnded: false, status: "submitted" } })),
    ...over,
  };
}
async function mount(d: ArchiveDeps) {
  await act(async () => {
    root.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page: PAGES[0] as Page, role: "student", institution: null } }, createElement(ArchivePage, { deps: d })));
  });
}
const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
const press = async (label: string) => { const b = button(label); expect(b, label).toBeTruthy(); await act(async () => { b!.click(); }); };

describe("Moja arhiva", () => {
  it("names the institution and offers another AAI account and the draft import when leaving (FAK-18)", async () => {
    await mount(deps());
    const move = host.querySelector("[data-archive-move]")!;
    expect(move.textContent).toContain(t.move.lead(null));
    expect(t.move.lead("Ogledni fakultet")).toContain("Ogledni fakultet");
    expect(move.textContent).toContain(t.move.draft);
    expect(button(t.move.signIn)).toBeTruthy();
  });

  it("lists the works by year and course with the day of deletion and the last submission", async () => {
    await mount(deps({ archive: async () => ({ kind: "ok", works: [work(), work({ workId: "rad-2", academicYear: "2024/2025", deletesOn: null, submissions: [] })] }) }));
    expect([...host.querySelectorAll("h2")].map((x) => x.textContent)).toEqual([t.year("2025./26."), t.year("2024./25."), t.all.title, t.move.title]);
    expect(host.querySelector("[data-archive-course] h3")?.textContent).toBe("Ogledni kolegij");
    expect([...host.querySelectorAll("[data-archive-deletes]")].map((x) => x.textContent)).toEqual([t.deletesOn("15. 3. 2027."), t.undecided]);
    expect(host.textContent).toContain(t.afterDeadline);
    expect(host.textContent).toContain(t.notSubmitted);
    // A work never submitted has nothing to export for the portfolio.
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === t.portfolio)).toHaveLength(1);
  });

  it("keeps an invalid date distinct from an undecided period even within one course", async () => {
    await mount(deps({ archive: async () => ({ kind: "ok", works: [
      work({ deletesOn: null }),
      work({ workId: "rad-2", deletesOn: "2027-02-29" }),
      work({ workId: "rad-3", deletesOn: "2028-02-29" }),
    ] }) }));
    const dates = [...host.querySelectorAll("li [data-archive-deletes]")].map(x => x.textContent);
    expect(dates).toEqual([t.undecided, t.dateUnavailable, t.deletesOn("29. 2. 2028.")]);
    expect(dates[2]).toContain("UTC");
    expect([...host.querySelectorAll("p")].filter(p => p.textContent === t.retentionScope)).toHaveLength(1);
    expect(host.textContent).toContain(submitText.retention.versions);
    expect(host.textContent).toContain(submitText.retention.partial);
  });

  it("says a day of deletion once for a year that shares it, and for each work when they differ", async () => {
    const texts = () => [...host.querySelectorAll("[data-archive-deletes]")].map((x) => x.textContent);
    await mount(deps({ archive: async () => ({ kind: "ok", works: [work(), work({ workId: "rad-2" })] }) }));
    expect(texts()).toEqual([t.deletesOn("15. 3. 2027.")]);
    act(() => root.unmount());
    root = createRoot(host);
    await mount(deps({ archive: async () => ({ kind: "ok", works: [work(), work({ workId: "rad-2", deletesOn: "2028-03-15" })] }) }));
    expect(texts()).toEqual([t.deletesOn("15. 3. 2027."), t.deletesOn("15. 3. 2028.")]);
  });

  it("opens the existing portfolio export of a work only when asked", async () => {
    const d = deps();
    await mount(d);
    expect(d.entry).not.toHaveBeenCalled();
    await press(t.portfolio);
    expect(d.entry).toHaveBeenCalledWith(A, "Ogledni esej");
    expect(host.querySelector("[data-pdf]")).not.toBeNull();
    expect(host.querySelector("[data-package]")).not.toBeNull();
  });

  it("says when the export of a work is not available", async () => {
    await mount(deps({ entry: async () => ({ kind: "skip" }) }));
    await press(t.portfolio);
    expect(host.textContent).toContain(t.portfolioNone);
  });

  it("asks for the package of all works and links its one-time download once it is ready", async () => {
    let list: ListOutcome = { kind: "ok", exports: [] };
    const d = deps({ exports: vi.fn(async () => list) });
    await mount(d);
    expect(host.querySelector("[data-archive-all]")?.getAttribute("data-archive-all")).toBe("none");
    list = ready();
    await press(t.all.request);
    expect(d.request).toHaveBeenCalledTimes(1);
    const link = [...host.querySelectorAll("a")].find((a) => a.textContent === t.all.download);
    expect(link?.getAttribute("href")).toBe(`/aplikacija/izvoz-podataka/${TOKEN}`);
    expect(button(t.all.request)).toBeUndefined();
  });

  it("shows a ready package of an earlier visit without a link, and a package in preparation without a request", async () => {
    await mount(deps({ exports: async () => ready() }));
    expect(host.textContent).toContain(t.all.noToken);
    expect([...host.querySelectorAll("a")].some((a) => a.textContent === t.all.download)).toBe(false);
    act(() => root.unmount());
    root = createRoot(host);
    await mount(deps({ exports: async () => ({ kind: "ok", exports: [{ exportId: E, state: "requested", requestedAt: "2026-12-19T10:00:00.000Z", expiresAt: null }] }) }));
    expect(host.textContent).toContain(t.all.preparing);
    expect(button(t.all.request)).toBeUndefined();
  });

  it.each([["open", t.all.open], ["limit", t.all.limit], ["unavailable", t.all.unavailable]] as const)("a refused request (%s) says why", async (kind, text) => {
    await mount(deps({ request: async () => ({ kind }) }));
    await press(t.all.request);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(text);
  });

  it("tells signed out, denied and unavailable apart, and reads again on retry", async () => {
    await mount(deps({ archive: async () => ({ kind: "signedOut" }) }));
    expect(host.textContent).toContain(t.signedOut);
    act(() => root.unmount());
    root = createRoot(host);
    const archive = vi.fn(async (): Promise<ArchiveOutcome> => ({ kind: "unavailable" }));
    await mount(deps({ archive }));
    expect(host.textContent).toContain(t.unavailable);
    archive.mockResolvedValueOnce({ kind: "ok", works: [] });
    await press(t.retry);
    expect(archive).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain(t.empty);
  });
});

describe("archive search and export recovery", () => {
  const search = (value: string) => act(async () => {
    const input = host.querySelector("input")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  it("reads each rule on demand and keeps it with its own work through searches and late responses", async () => {
    const archive = vi.fn(async (): Promise<ArchiveOutcome> => ({ kind: "ok", works: [
      work(), work({ workId: "rad-2", assignmentTitle: "Čitanje", deletesOn: null }),
    ] }));
    const rule = submitText.retention;
    let finish!: (value: WorkRetention) => void;
    const read = vi.mocked(readWorkRetention).mockReset()
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ state: "bound", kind: "permanent", listName: "Ogledni popis", listMark: "8.1" })
      .mockResolvedValueOnce(null);
    await mount(deps({ archive }));
    const fold = (title: string) => [...host.querySelectorAll("details")].find(el => el.querySelector("summary")?.textContent === t.rule + " — " + title)!;
    const toggle = (el: HTMLDetailsElement, open: boolean) => act(async () => {
      el.open = open;
      el.dispatchEvent(new Event("toggle"));
    });
    const first = fold("Ogledni esej");
    const second = fold("Čitanje");
    expect(read).not.toHaveBeenCalled();
    await toggle(first, true);
    expect(first.textContent).toContain(rule.checking);
    await search("citanje");
    expect(first.closest("li")!.hidden).toBe(true);
    await toggle(second, true);
    await act(async () => finish({ state: "not_set" }));
    await search("");
    expect(first.textContent).toContain(rule.notSet);
    expect(first.textContent).not.toContain(rule.permanent);
    expect(second.textContent).toContain(rule.previous);
    expect(second.textContent).toContain(rule.permanent);
    expect(second.textContent).toContain(rule.list("Ogledni popis", "8.1"));
    expect(second.textContent).not.toContain(rule.notSet);
    expect(host.textContent).not.toContain(rule.next);
    expect(read.mock.calls).toEqual([["rad-1"], ["rad-2"]]);
    await toggle(second, false);
    await toggle(second, true);
    expect(second.textContent).toContain(rule.missing);
    expect(second.textContent).not.toContain(rule.permanent);
    expect(archive).toHaveBeenCalledTimes(1);
    expect(host.querySelectorAll("[data-archive-deletes]")).toHaveLength(2);
  });

  it("searches title, course and year together and keeps a previously opened work when cleared", async () => {
    const d = deps({ archive: async () => ({ kind: "ok", works: [
      work(), work({ workId: "rad-2", assignmentTitle: "Čitanje", courseName: "Književnost", academicYear: "2024/2025" }),
    ] }) });
    await mount(d);
    await press(t.portfolio);
    await search("2024 knjizevnost CITANJE");
    const visible = () => [...host.querySelectorAll("section[data-archive-year]:not([hidden])")].map(s => s.getAttribute("data-archive-year"));
    expect(visible()).toEqual(["2024/2025"]);
    await search("2024 esej");
    expect(visible()).toEqual([]);
    expect(host.textContent).toContain(t.noMatches);
    expect(host.textContent).not.toContain(t.retentionScope);
    await search("");
    expect(visible()).toEqual(["2025/2026", "2024/2025"]);
    expect(host.querySelector("[data-pdf]")).not.toBeNull();
    expect(d.entry).toHaveBeenCalledTimes(1);
    expect(d.exports).toHaveBeenCalledTimes(1);
    expect(d.request).not.toHaveBeenCalled();
  });

  it("retries one unavailable work without requesting an archive package", async () => {
    const d = deps();
    vi.mocked(d.entry).mockResolvedValueOnce({ kind: "unavailable" });
    await mount(d);
    await press(t.portfolio);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.portfolioNone);
    await press(t.retry);
    expect(host.querySelector("[data-pdf]")).not.toBeNull();
    expect(d.request).not.toHaveBeenCalled();
  });

  it("offers a return to the archive after a session expires during a single export", async () => {
    await mount(deps({ entry: async () => ({ kind: "signedOut" }) }));
    await press(t.portfolio);
    expect(host.querySelector("[role=alert] a")?.textContent).toBe(t.signIn);
    expect(button(t.retry)).toBeUndefined();
  });

  it("does not offer a second package while the first request awaits the updated list", async () => {
    let finish!: (value: ListOutcome) => void;
    const pending = new Promise<ListOutcome>(resolve => { finish = resolve; });
    const d = deps();
    vi.mocked(d.exports).mockResolvedValueOnce({ kind: "ok", exports: [] }).mockReturnValueOnce(pending);
    await mount(d);
    await press(t.all.request);
    expect(button(t.all.request)).toBeUndefined();
    await act(async () => { finish(ready()); });
    expect(host.querySelector("[data-archive-all] a")?.textContent).toBe(t.all.download);
    expect(d.request).toHaveBeenCalledTimes(1);
  });
});
