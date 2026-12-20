import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { studioFixture } from "../../../../e2e/studio-fixture";
import { readStudioFile } from "./studio-package";
import { clearStudioResume, loadStudioResume, saveStudioResume, studioResumeKey } from "./studio-resume";

const scope = { studentId: "student-private", documentId: "work-private" };
const selection = { selectedIds: ["blk_" + "a".repeat(32)], includeHistory: true };
const file = (text = "private content") => new File([text], "private.ductura");
const rows = new Map<string, string>();
beforeEach(() => {
  rows.clear();
  vi.stubGlobal("window", { localStorage: {
    get length() { return rows.size; },
    key: (i: number) => [...rows.keys()][i] ?? null,
    getItem: (name: string) => rows.get(name) ?? null,
    setItem: (name: string, value: string) => rows.set(name, value),
    removeItem: (name: string) => rows.delete(name),
  } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("binds a hint to exact bytes, student and document and never serializes extra fields", async () => {
  const key = await studioResumeKey(scope, file());
  const extra = { ...selection, payload: "private content", attachments: ["private image"], importId: "private id" };
  expect(saveStudioResume(key, extra)).toBe(true);
  expect(JSON.stringify([...rows])).not.toContain("private");
  expect(loadStudioResume(await studioResumeKey(scope, new File(["private content"], "renamed.ductura")))).toEqual(selection);
  expect(loadStudioResume(await studioResumeKey(scope, file("changed")))).toBeNull();
  expect(loadStudioResume(await studioResumeKey({ ...scope, studentId: "other" }, file()))).toBeNull();
  expect(loadStudioResume(await studioResumeKey({ ...scope, documentId: "other" }, file()))).toBeNull();
  expect(await studioResumeKey({ documentId: "work" }, file())).toBeNull();
  expect(await studioResumeKey({ ...scope, documentId: "" }, file())).toBeNull();
  expect(clearStudioResume(key)).toBe(true);
  expect(loadStudioResume(key)).toBeNull();
});

it("uses the verified file digest without a second file read", async () => {
  const source = new File([Uint8Array.from(await studioFixture())], "test.ductura");
  const spy = vi.spyOn(source, "arrayBuffer");
  await readStudioFile(source);
  expect(await studioResumeKey(scope, source)).toBeTruthy();
  expect(spy).toHaveBeenCalledTimes(1);
});

it("evicts expired hints even on another file and bounds storage", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(100);
  rows.set("unrelated", "untouched");
  const key = await studioResumeKey(scope, file());
  saveStudioResume(key, selection);
  now.mockReturnValue(100 + 86_400_000);
  loadStudioResume(await studioResumeKey(scope, file("other")));
  expect(rows.has(key!)).toBe(false);
  for (let i = 0; i < 10; i++) {
    now.mockReturnValue(90_000_000 + i);
    saveStudioResume(await studioResumeKey(scope, file(String(i))), selection);
  }
  expect(rows.size).toBe(9);
  expect(rows.get("unrelated")).toBe("untouched");
  expect(loadStudioResume(await studioResumeKey(scope, file("0")))).toBeNull();
  expect(loadStudioResume(await studioResumeKey(scope, file("9")))).toEqual(selection);
});

it("discards malformed or future records and rejects invalid selections", async () => {
  const key = (await studioResumeKey(scope, file()))!;
  for (const invalid of ["{", "null", "x".repeat(20_001), JSON.stringify({ ...selection, savedAt: Date.now() + 10_000 }),
    JSON.stringify({ ...selection, savedAt: Date.now(), receipt: {} }),
    JSON.stringify({ ...selection, savedAt: Date.now(), includeHistory: "yes" })]) {
    rows.set(key, invalid);
    expect(loadStudioResume(key)).toBeNull();
    expect(rows.has(key)).toBe(false);
  }
  for (const selectedIds of [[], ["bad"], [...selection.selectedIds, ...selection.selectedIds],
    Array.from({ length: 501 }, (_, i) => "blk_" + i.toString(16).padStart(32, "0"))]) {
    expect(saveStudioResume(key, { ...selection, selectedIds })).toBe(false);
  }
  expect(saveStudioResume("other", selection)).toBe(false);
  expect(clearStudioResume("other")).toBe(false);
});

it("degrades gracefully if storage is blocked", async () => {
  const key = await studioResumeKey(scope, file());
  vi.stubGlobal("window", { get localStorage() { throw new Error("blocked"); } });
  expect(saveStudioResume(key, selection)).toBe(false);
  expect(loadStudioResume(key)).toBeNull();
  expect(clearStudioResume(key)).toBe(false);
});
