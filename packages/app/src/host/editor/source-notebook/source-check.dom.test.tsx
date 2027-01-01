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

async function refresh(list: typeof sources, documentId = "work") {
  await act(async () => root.render(<SourceNotebookHost documentId={documentId} editor={{ isEditable: false } as never}
    supported sources={list} canInsert={false} />));
}

it("binds the draft to its original source across reordering, disappearance and recovery", async () => {
  await open();
  await click(t.check);
  fill(0, "Nalaz za prvi izvor");
  await refresh([sources[1]!, sources[0]!]);
  const select = host.querySelector("select")!;
  expect(select.value).toBe("a");
  expect(select.disabled).toBe(true);
  act(() => { select.value = "b"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await refresh([sources[1]!]);
  expect(host.textContent).toContain(t.checkUnavailable);
  expect(host.querySelector('button[type="submit"]')?.hasAttribute("disabled")).toBe(true);
  await refresh([]);
  expect(host.querySelector("textarea")?.value).toBe("Nalaz za prvi izvor");
  await act(async () => host.querySelector("form")!.requestSubmit());
  expect(createSourceNote).not.toHaveBeenCalled();
  await refresh(sources);
  expect(host.querySelector("select")?.value).toBe("a");
  vi.mocked(createSourceNote).mockResolvedValue({ kind: "notFound" });
  await click(t.save);
  expect(createSourceNote).toHaveBeenCalledExactlyOnceWith("work", "a", {
    note: "O autoru: Nalaz za prvi izvor", page: "", quote: "",
  });
  expect(host.textContent).toContain(t.checkUnavailable);
  expect(host.querySelector("textarea")?.value).toBe("Nalaz za prvi izvor");
  await click(t.cancel);
  expect(host.textContent).not.toContain(t.checkUnavailable);
});

it("never restores private observations in another work with the same source", async () => {
  await open();
  await click(t.check);
  fill(1, "Samo za ovaj rad");
  await refresh(sources.slice(0, 1), "other");
  await act(async () => {
    const details = host.querySelector("details")!;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
  });
  await click(t.check);
  expect(host.querySelectorAll("textarea")[1]?.value).toBe("");
  expect(createSourceNote).not.toHaveBeenCalled();
});

it("records funding and conflict of interest only as far as the student wrote them", async () => {
  await open();
  await click(t.fundingCheck);
  expect(host.textContent).toContain(t.fundingHint);
  await click(t.save);
  expect(host.textContent).toContain(t.needFunding);
  expect(createSourceNote).not.toHaveBeenCalled();
  fill(0, "Ogledna zaklada, navedeno u zahvali.");
  const note = "Financiranje: Ogledna zaklada, navedeno u zahvali.";
  const saved = { id: "example", note, page: null, quote: null };
  vi.mocked(createSourceNote).mockResolvedValue({ kind: "ok", note: saved });
  vi.mocked(readSourceNotes).mockResolvedValue({ kind: "ready", notes: [saved] });
  await click(t.save);
  expect(createSourceNote).toHaveBeenCalledExactlyOnceWith("work", "a", { note, quote: "", page: "" });
  expect(host.querySelector("li p")?.textContent).toBe(note);
  // The empty field leaves no line behind, so nothing reads as "no conflict".
  expect(host.querySelector("li")?.textContent).not.toContain(t.conflict);
});
