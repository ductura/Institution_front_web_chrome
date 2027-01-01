// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { readSourceNotes } from "@/client/source-notebook";
import { SourceNotebookHost } from "./SourceNotebookHost";
import { backLinks, readLinks, withLink, writeLinks } from "./links";
import { sourceNotebookHr as t } from "./messages.hr";

vi.mock("@/client/source-notebook", () => ({
  readSourceNotes: vi.fn(), createSourceNote: vi.fn(), updateSourceNote: vi.fn(), deleteSourceNote: vi.fn(),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.resetAllMocks();
});

const notes = [
  { id: "a", note: "Bilješka A", page: null, quote: null },
  { id: "b", note: "Bilješka B", page: null, quote: null },
];

async function open() {
  vi.mocked(readSourceNotes).mockResolvedValue({ kind: "ready", notes });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<SourceNotebookHost documentId="work" editor={{ isEditable: false } as never}
    supported sources={[{ id: "s", label: "Ogledni rad" }]} canInsert={false} />));
  await act(async () => {
    const details = host.querySelector("details")!;
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
  });
}

const rows = () => Array.from(host.querySelectorAll<HTMLElement>("li[data-note]"));
const choose = (row: HTMLElement) => act(() => {
  const select = row.querySelector("select")!;
  select.value = select.options[select.options.length - 1]!.value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
});

it("shows A as a back link on B, keeps it on the device and jumps to it", async () => {
  await open();
  choose(rows()[0]!);
  const back = () => rows()[1]!.querySelector(`ul[aria-label="${t.linksBack}"]`);
  expect(back()?.textContent).toContain("Bilješka A");
  expect(rows()[0]!.querySelector(`ul[aria-label="${t.linksOut}"]`)?.textContent).toContain("Bilješka B");

  act(() => root.unmount());
  host.remove();
  await open();
  expect(back()?.textContent).toContain("Bilješka A");
  await act(async () => back()!.querySelector("button")!.click());
  expect(document.activeElement).toBe(rows()[0]);

  const unlink = Array.from(rows()[0]!.querySelectorAll("button")).find((b) => b.textContent === t.unlink)!;
  act(() => unlink.click());
  expect(back()).toBeNull();
});

it("links one way, never a note to itself, and survives a broken store", () => {
  const links = withLink(withLink(new Map(), "a", "b", true), "a", "a", true);
  expect([backLinks(links, "b"), backLinks(links, "a")]).toEqual([["a"], []]);
  expect(withLink(links, "a", "b", false).size).toBe(0);
  const broken = { getItem: () => "{", setItem: () => { throw new Error("full"); } };
  expect(readLinks("work", broken).size).toBe(0);
  expect(writeLinks("work", links, broken)).toBe(false);
});
