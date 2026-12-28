// @vitest-environment jsdom
// IDE-A10: the student's notes on a source stand in the citation window. Every note is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

const read = vi.fn();
vi.mock("@/client/source-notebook", () => ({ readSourceNotes: (...a: unknown[]) => read(...a) }));
const { ChosenNotes } = await import("./ChosenNotes");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.clearAllMocks(); });
async function show(result: unknown, documentId = "d1") {
  read.mockResolvedValue(result);
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(ChosenNotes, { documentId, sourceId: "s1" })); });
  return host.textContent;
}
const note = (id: string, fields: object) => ({ id, page: null, note: null, quote: null, ...fields });

it("shows the student's words before the quotes, with the page, and says how many are left", async () => {
  const out = await show({ kind: "ready", notes: [note("1", { quote: "Ogledni navod" }), note("2", { page: "12", note: "Za uvod" }),
    note("3", { note: "Za raspravu" }), note("4", { quote: "Drugi navod" }), note("5", { page: "3" })] });
  expect(read.mock.calls[0]!.slice(0, 2)).toEqual(["d1", "s1"]);
  expect(out).toBe("Vaše bilješke uz izvorStr. 12: Za uvodZa raspravu„Ogledni navod”Još bilješki uz izvor: 1.");
});

it("draws nothing without notes or a work, and says when they cannot be read", async () => {
  expect(await show({ kind: "ready", notes: [] })).toBe("");
  expect(await show({ kind: "ready", notes: [] }, "")).toBe("");
  expect(read).toHaveBeenCalledTimes(1);
  expect(await show({ kind: "unavailable" })).toContain("trenutačno se ne mogu prikazati");
});

it("hides the previous work's notes immediately even if both works use the same source id", async () => {
  await show({ kind: "ready", notes: [note("1", { note: "Samo za prvi rad" })] });
  expect(document.body.textContent).toContain("Samo za prvi rad");
  let finish!: (value: unknown) => void;
  read.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  await act(async () => { root!.render(h(ChosenNotes, { documentId: "d2", sourceId: "s1" })); });
  expect(document.body.textContent).toBe("");
  await act(async () => { finish({ kind: "ready", notes: [note("2", { note: "Za drugi rad" })] }); });
  expect(document.body.textContent).toContain("Za drugi rad");
  await act(async () => { root!.render(h(ChosenNotes, { documentId: "", sourceId: "s1" })); });
  expect(document.body.textContent).toBe("");
  expect(read).toHaveBeenCalledTimes(2);
});
