// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createSourceNote, readSourceNotes } from "@/client/source-notebook";
import { SourceNotebookHost } from "./SourceNotebookHost";
import { sourceNotebookHr as t } from "./messages.hr";

vi.mock("@/client/source-notebook", () => ({
  readSourceNotes: vi.fn(), createSourceNote: vi.fn(), updateSourceNote: vi.fn(), deleteSourceNote: vi.fn(),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const sources = [{ id: "a", label: "Ogledni rad" }, { id: "b", label: "Ogledni časopis" }];
const host = document.createElement("div");
let root: Root;

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.resetAllMocks();
});

async function open(count = 1) {
  vi.mocked(readSourceNotes).mockResolvedValue({ kind: "ready", notes: [] });
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<SourceNotebookHost documentId="work" editor={{ isEditable: false } as never}
    supported sources={sources.slice(0, count)} canInsert={false} />));
  await act(async () => {
    const details = host.querySelector("details")!;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
  });
}

async function click(label: string) {
  const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent === label)!;
  await act(async () => button.click());
}

function fill(index: number, value: string) {
  const area = host.querySelectorAll("textarea")[index]!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

it("writes only an explicitly saved private note for the chosen source and reads it back", async () => {
  await open(2);
  await click(t.check);
  expect(host.textContent).toContain(t.checkHint);
  await click(t.save);
  expect(host.textContent).toContain(t.needSource);
  const select = host.querySelector("select")!;
  act(() => { select.value = "b"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  fill(0, "  ");
  await click(t.save);
  expect(host.textContent).toContain(t.needCheck);
  fill(0, "Profil u registru.");
  fill(1, "Podatak iz kataloga.");
  expect(createSourceNote).not.toHaveBeenCalled();
  const note = "O autoru: Profil u registru.\nO izdavaču: Podatak iz kataloga.";
  const saved = { id: "example", note, page: null, quote: null };
  vi.mocked(createSourceNote).mockResolvedValue({ kind: "ok", note: saved });
  vi.mocked(readSourceNotes).mockImplementation(async (_, id) => ({ kind: "ready", notes: id === "b" ? [saved] : [] }));
  await click(t.save);
  expect(createSourceNote).toHaveBeenCalledExactlyOnceWith("work", "b", { note, quote: "", page: "" });
  expect(host.querySelector("li p")?.textContent).toBe(note);
  expect(host.querySelector("blockquote")).toBeNull();
  await click(t.edit);
  expect(host.querySelectorAll("textarea")[1]?.value).toBe(note);
});

it("retains a single observation after failure and discards it on cancel", async () => {
  await open();
  await click(t.check);
  fill(1, "Ogledni katalog");
  vi.mocked(createSourceNote).mockResolvedValue({ kind: "unavailable" });
  await click(t.save);
  expect(createSourceNote).toHaveBeenCalledWith("work", "a", { note: "O izdavaču: Ogledni katalog", quote: "", page: "" });
  expect(host.textContent).toContain(t.saveFailed);
  expect(host.querySelectorAll("textarea")[1]?.value).toBe("Ogledni katalog");
  await click(t.cancel);
  await click(t.add);
  expect(host.textContent).toContain(t.formQuote);
  fill(0, "Primjer");
  await click(t.save);
  expect(createSourceNote).toHaveBeenLastCalledWith("work", "a", { note: "", quote: "Primjer", page: "" });
});
