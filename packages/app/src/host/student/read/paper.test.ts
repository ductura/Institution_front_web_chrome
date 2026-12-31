import { beforeEach, describe, expect, it, vi } from "vitest";

const { version, versions } = vi.hoisted(() => ({ version: vi.fn(), versions: vi.fn() }));
vi.mock("../../../../../../src/client/time-machine.ts", () => ({ readTimeMachineVersion: version, readOwnVersions: versions }));
import { paperReader } from "./paper";

const document = (text: string) => JSON.stringify({ nodes: [{ type: "paragraph", children: [{ type: "text", text }] }] });
const work = (more: object = {}) => ({ workId: "w1", assignmentId: "a1", revision: 3, workKind: "text", language: "hr", ...more });
const api = vi.fn();
const reader = () => paperReader(api as never);
const works = (...list: object[]) => api.mockImplementation(async (route: string) => route === "student-work.works.get" ? { ok: true, body: { works: list } } : { ok: false, status: 503 });
beforeEach(() => { api.mockReset(); version.mockReset().mockResolvedValue({ kind: "ready", document: document("Tekst rada") }); versions.mockReset(); works(work()); });

describe("the sheet of a task", () => {
  it("shows the work's last saved text and reads it once", async () => {
    const paper = reader();
    expect(await paper.text("a1", "end")).toEqual({ blocks: [{ kind: "p", text: "Tekst rada" }], short: true, language: "hr" });
    await Promise.all([paper.text("a1", "end"), paper.text("a1", "end")]);
    expect(version).toHaveBeenCalledExactlyOnceWith("w1", 3, api);
    await paper.text("a2", "end");
    expect(api).toHaveBeenCalledTimes(1);
  });
  it("shows no text for a work without any, of another kind, or that is not one work", async () => {
    for (const list of [[], [work({ revision: 0 })], [work({ workKind: "spreadsheet" })], [work(), work({ workId: "w2" })]]) {
      works(...list);
      expect(await reader().text("a1", "end")).toBeNull();
    }
    expect(version).not.toHaveBeenCalled();
  });
  it("of a returned work shows the submitted text when the current one is not readable", async () => {
    version.mockResolvedValueOnce({ kind: "notFound" }).mockResolvedValueOnce({ kind: "ready", document: document("Predani tekst") });
    versions.mockResolvedValue({ kind: "ready", versions: [{ kind: "autosave", revision: 3 }, { kind: "submission", revision: 2 }] });
    expect((await reader().text("a1", "start"))?.blocks).toEqual([{ kind: "p", text: "Predani tekst" }]);
    expect(version).toHaveBeenLastCalledWith("w1", 2, api);
  });
  it("shows nothing when a read fails", async () => {
    version.mockRejectedValueOnce(new Error("offline"));
    expect(await reader().text("a1", "end")).toBeNull();
    version.mockResolvedValueOnce({ kind: "unavailable" });
    expect(await reader().text("a1", "end")).toBeNull();
    expect(await reader().cover("a1")).toBeNull();
  });
  it("gives the title page the faculty and the author the server knows", async () => {
    api.mockResolvedValue({ ok: true, body: { titlePageValues: { university: null, faculty: "Ogledni fakultet", author: "Ogledna Osoba", mentor: "x" } } });
    const paper = reader();
    expect(await paper.cover("a1")).toEqual({ university: null, faculty: "Ogledni fakultet", author: "Ogledna Osoba" });
    await paper.cover("a1");
    expect(api).toHaveBeenCalledTimes(1);
  });
});

it("retries both work discovery and document reads without caching errors", async () => {
  api.mockResolvedValueOnce({ ok: false, status: 503 });
  version.mockResolvedValueOnce({ kind: "unavailable" });
  const paper = reader();
  expect(await paper.text("a1", "all")).toBeNull();
  expect(await paper.text("a1", "all")).toBeNull();
  expect((await paper.text("a1", "all"))?.document).toEqual(document("Tekst rada"));
  expect(api).toHaveBeenCalledTimes(2);
});
