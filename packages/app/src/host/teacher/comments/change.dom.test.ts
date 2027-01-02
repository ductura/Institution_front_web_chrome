// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { CommentThread } from "@/client/comments";
import { createTextAnchor } from "@/domain/collaboration";
import { readEarlierPlace } from "../../editor/comments/earlier-place";
import { CommentChange, ReviewTextProvider } from "./CommentChange";

vi.mock("../../editor/comments/earlier-place", () => ({ readEarlierPlace: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const id = "22222222-2222-4222-8222-222222222221" as never;
const quote = "Ogledni navod";
const entry = { id: "c1", role: "teacher", body: "Dopuni.", isOwn: true, createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null } as const;
const thread: CommentThread = {
  id: "t1", number: 1, revision: 3, state: "open", comments: [entry],
  anchor: createTextAnchor({ nodeId: id, nodeText: quote, start: 0, end: quote.length }),
};
const found = { kind: "found", revision: 3, before: "", quote, after: "" } as const;
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
function render(text = quote, nodeId = id, edition: number | "live" = "live", documentId = "rad", target = thread) {
  act(() => root.render(h(ReviewTextProvider, {
    documentId, edition, children: h(CommentChange, { thread: target }),
    doc: { schemaVersion: 1, nodes: [{ type: "paragraph", id: nodeId, children: [{ type: "text", text, marks: [] }] }] },
  })));
}
const click = async () => act(async () => host.querySelector("button")!.click());
beforeEach(() => { root = createRoot(host); });
afterEach(() => {
  act(() => root.unmount());
  vi.resetAllMocks();
});

it("never matches identical text in a different block or compares backwards", async () => {
  render(quote, id, 2);
  expect(host.querySelector("button")).toBeNull();
  render(quote, "other" as never);
  await click();
  expect(host.textContent).toContain("nema odlomka");
  expect(readEarlierPlace).not.toHaveBeenCalled();
});

it("says that there is no change to open on the comment's own version (OC-51)", () => {
  render(quote, id, 3);
  expect(host.querySelector("button")).toBeNull();
  expect(host.textContent).toBe("Komentar je na prikazanoj verziji, pa nema izmjena za usporedbu.");
  expect(readEarlierPlace).not.toHaveBeenCalled();
});

it("retries an unavailable read and updates the comparison with the displayed text", async () => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(found);
  render();
  await click();
  expect(host.querySelector("ins")).toBeNull();
  await act(async () => host.querySelectorAll("button")[1]!.click());
  expect(host.textContent).toContain("nije se promijenio");
  render("Novi navod");
  expect(host.querySelector("ins")?.textContent).toContain("Novi");
  expect(readEarlierPlace).toHaveBeenCalledTimes(2);
  render(quote, id, "live", "drugi");
  expect(host.querySelector("ins")).toBeNull();
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
});

const partial = { ...found, before: "🥕 U vrtu raste ", quote: "mrkva", after: " u gredici." };
function renderEdit(text: string, original: typeof partial = partial) {
  const { before, quote, after } = original;
  const anchor = createTextAnchor({ nodeId: id, nodeText: before + quote + after, start: before.length, end: before.length + quote.length });
  vi.mocked(readEarlierPlace).mockResolvedValue(original);
  render(text, id, "live", "rad", { ...thread, anchor });
}

it("focuses the verified selection, then shows the entire paragraph without another read", async () => {
  renderEdit("🥕 U vrtu raste salata u gredici.");
  await click();
  expect(host.querySelector("del")?.textContent).toContain("mrkva");
  expect(host.querySelector("ins")?.textContent).toContain("salata");
  expect(host.textContent).not.toContain("U vrtu raste");
  await act(async () => host.querySelectorAll("button")[1]!.click());
  expect(host.textContent).toContain("U vrtu raste");
  expect(host.textContent).toContain("u gredici.");
  await act(async () => host.querySelectorAll("button")[1]!.click());
  expect(host.textContent).not.toContain("U vrtu raste");
  expect(readEarlierPlace).toHaveBeenCalledTimes(1);
});

it("shows a deletion and falls back to the full paragraph if a live edit changes the boundaries", async () => {
  renderEdit("🥕 U vrtu raste  u gredici.");
  await click();
  expect(host.textContent).toContain("Navod je uklonjen");
  expect(host.querySelector("del")?.textContent).toContain("mrkva");
  renderEdit("U drugom vrtu raste salata.");
  expect(host.textContent).toContain("Granice navoda nisu jasne");
  expect(host.textContent).not.toContain("Prikaži cijeli odlomak");
  expect(host.textContent).toContain("gredici");
  expect(readEarlierPlace).toHaveBeenCalledTimes(1);
});

it("does not attribute another edit to a repeated quote when the context differs", async () => {
  renderEdit("Mrkva, mrkva i opet mrkva.");
  await click();
  expect(host.textContent).toContain("Izvorni navod postoji u odlomku");
  expect(host.textContent).not.toContain("Na mjestu navoda");
});

const compare = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => compare }));

it.each(["noVersion", "unavailable"] as const)("separates a text match without an id after %s", async kind => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind });
  // A box is one comparison block. The match at the expected offset is a
  // separate, unchanged paragraph, not the paragraph inside the box.
  const current = quote + " s dopunom";
  const blocks = [
    { kind: "paragraph", text: "Drugi red.\n" + quote, change: "removed" },
    { kind: "paragraph", text: "Drugi red.\n" + current, change: "added" },
    { kind: "paragraph", text: current, change: "unchanged" },
  ];
  compare.mockResolvedValueOnce({ ok: true, body: { from: 3, to: 5, blocks } });
  render(current, id, 5);
  await click();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("ne potvrđuje");
  expect(host.textContent).toContain("Podudaranje u V3");
  expect([...host.querySelectorAll("p")].filter(p => p.textContent === current)).toHaveLength(2);
  expect(host.textContent).not.toContain("nije se promijenio");
  expect(host.querySelector("ins,del")).toBeNull();
  expect(compare).toHaveBeenCalledTimes(1);
  render("Novi tekst", id, 5);
  expect(host.textContent).not.toContain(current);
});

it.each(["signedOut", "notInVersion"] as const)("makes no comparison after %s", async kind => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind });
  render(quote, id, 5);
  await click();
  expect(compare).not.toHaveBeenCalled();
  expect(host.querySelector("ins,del")).toBeNull();
});

it("does not start a fallback for a request whose document was replaced", async () => {
  let finish!: () => void;
  vi.mocked(readEarlierPlace).mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ kind: "noVersion" });
  }));
  render(quote, id, 5);
  await click();
  render(quote, id, 5, "drugi");
  await act(async () => finish());
  expect(compare).not.toHaveBeenCalled();
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
});

it("does not claim the quote was absent when more than one earlier passage matches", async () => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind: "noVersion" });
  const old = { kind: "paragraph", text: quote, change: "removed" };
  const blocks = [old, old, { kind: "paragraph", text: "Dopuna", change: "added" }];
  compare.mockResolvedValueOnce({ ok: true, body: { from: 3, to: 5, blocks } });
  render("Dopuna", id, 5);
  await click();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("nije moguće pouzdano potvrditi");
  expect(host.textContent).not.toContain("nije pronađen");
  expect(host.querySelector("ins,del")).toBeNull();
});

it("discards a late text match when the visible version changes", async () => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind: "unavailable" });
  let finish!: () => void;
  compare.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ ok: true, body: { from: 3, to: 5, blocks: [
      { kind: "paragraph", text: quote + " iz prve usporedbe", change: "removed" },
      { kind: "paragraph", text: "Dopuna", change: "added" },
    ] } });
  }));
  render("Dopuna", id, 5);
  await click();
  expect(compare).toHaveBeenCalledTimes(1);
  render("Dopuna", id, 6);
  await act(async () => finish());
  expect(host.textContent).not.toContain("iz prve usporedbe");
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
});

it.each(["noVersion", "unavailable"] as const)("marks differences between the two texts without inferring a revision after %s", async kind => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind });
  const old = quote + ".";
  const current = old + " Voda dotječe s krova.";
  const blocks = [
    { kind: "paragraph", text: old, change: "removed" },
    { kind: "paragraph", text: current, change: "added" },
  ];
  compare.mockResolvedValueOnce({ ok: true, body: { from: 3, to: 5, blocks } });
  render(current, id, 5);
  await click();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("ne potvrđuje");
  expect(host.querySelector("ins")?.textContent).toBe(" Voda dotječe s krova.");
  expect([...host.querySelectorAll("p")].map(p => p.textContent)).toEqual(expect.arrayContaining([old, current]));
  expect(host.textContent).not.toContain("Na mjestu navoda");
});

it("does not claim that a quote absent from the second match was deleted", async () => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind: "noVersion" });
  const blocks = [
    { kind: "paragraph", text: quote, change: "removed" },
    { kind: "paragraph", text: "Dopuna", change: "added" },
  ];
  compare.mockResolvedValueOnce({ ok: true, body: { from: 3, to: 5, blocks } });
  render("Dopuna", id, 5);
  await click();
  expect(host.querySelector('[role="status"]')?.textContent).toContain("ne potvrđuje");
  expect(host.querySelector("mark")?.textContent).toBe(quote);
  expect(host.querySelector("ins")?.textContent).toBe("Dopuna");
  expect(host.querySelector("del")).toBeNull();
  expect(host.textContent).not.toContain("Navod je uklonjen");
});
