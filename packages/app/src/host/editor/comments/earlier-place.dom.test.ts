// @vitest-environment jsdom
// V11-PREMJESTENO-WEB: a comment whose text is gone shows its place in the submitted version it was
// written on, and can be linked by hand to a new place that is never sent. Invented text only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createTextAnchor } from "@/domain/collaboration";
import EarlierPlace from "./EarlierPlace";
import { readEarlierPlace } from "./earlier-place";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "22222222-2222-4222-8222-222222222221" as never;
const TEXT = "Izmišljena rečenica o metodi rada.";
const ANCHOR = createTextAnchor({ nodeId: ID, nodeText: TEXT, start: 11, end: 19 });
const DOC = { schemaVersion: 3, sources: [], nodes: [{ type: "paragraph", id: ID, children: [{ type: "text", text: TEXT, marks: [] }] }] };
const readOf = (answer: unknown) => vi.fn(async () => answer) as never;

const calls = (fn: unknown) => (fn as ReturnType<typeof vi.fn>).mock.calls;
const NOT_FOUND = { kind: "notFound" };
const reads = (mentor: unknown, teacher: unknown = NOT_FOUND) => ({ mentor: readOf(mentor), teacher: readOf(teacher) });
const FOUND = { kind: "found", revision: 3, before: "Izmišljena ", quote: "rečenica", after: " o metodi rada." };

describe("the earlier submitted place of a lost comment", () => {
  it("the mentor's read (work.version.get) of the thread's own revision, an older submission included, finds the quote", async () => {
    const r = reads({ kind: "ready", revision: 3, document: JSON.stringify(DOC) });
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, r)).toEqual(FOUND);
    expect(calls(r.mentor)).toEqual([["rad-1", 3]]);
    expect(calls(r.teacher)).toHaveLength(0);
  });

  it("on 404 asks the course teacher's route (live submission only); 404 from both is no version", async () => {
    const r = reads(NOT_FOUND, { kind: "document", document: DOC });
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, r)).toEqual(FOUND);
    expect(calls(r.teacher)).toEqual([["rad-1", 3]]);
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, reads(NOT_FOUND))).toEqual({ kind: "noVersion" });
  });

  it("asks nothing without a revision and guesses no place", async () => {
    const r = reads({ kind: "ready", revision: 3, document: JSON.stringify(DOC) });
    expect(await readEarlierPlace("rad-1", ANCHOR, null, r)).toEqual({ kind: "noVersion" });
    expect(calls(r.mentor)).toHaveLength(0);
    const other = { ...DOC, nodes: [{ ...DOC.nodes[0]!, children: [{ type: "text", text: "Drugi izmišljeni tekst.", marks: [] }] }] };
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, reads({ kind: "ready", revision: 3, document: JSON.stringify(other) }))).toEqual({ kind: "notInVersion" });
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, reads({ kind: "ready", revision: 3, document: "{" }))).toEqual({ kind: "unavailable" });
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, reads({ kind: "signedOut" }))).toEqual({ kind: "signedOut" });
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, reads({ kind: "unavailable" }))).toEqual({ kind: "unavailable" });
    expect(await readEarlierPlace("rad-1", ANCHOR, 3, reads(NOT_FOUND, { kind: "signedOut" }))).toEqual({ kind: "signedOut" });
  });
});

describe("EarlierPlace", () => {
  afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); });

  const mount = (props: Record<string, unknown>) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    act(() => { root.render(createElement(EarlierPlace, { documentId: "rad-1", anchor: ANCHOR, revision: 3, selected: null, onShow: () => {}, ...props } as never)); });
    const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    return { host, root, button };
  };

  it("shows the block of the submitted version with the quote marked", async () => {
    const read = vi.fn(async () => ({ kind: "found", revision: 3, before: "Izmišljena ", quote: "rečenica", after: " o metodi rada." }));
    const { host, root, button } = mount({ read });
    await act(async () => { button("Prikaži u prethodnoj predanoj verziji")!.click(); });
    expect(read).toHaveBeenCalledWith("rad-1", ANCHOR, 3);
    expect(host.querySelector("blockquote")!.textContent).toBe("U predanoj verziji 3: Izmišljena rečenica o metodi rada.");
    expect(host.querySelector("mark")!.textContent).toBe("rečenica");
    act(() => root.unmount());
  });

  it("links to the selected place only on screen: nothing is sent and the link can be shown or removed", () => {
    const fetch = vi.spyOn(globalThis, "fetch");
    const selected = createTextAnchor({ nodeId: ID, nodeText: TEXT, start: 22, end: 28 });
    const onShow = vi.fn();
    const range = { nodeId: ID, start: 22, end: 28 };
    const { host, root, button } = mount({ selected, onShow, locate: () => range });
    act(() => { button("Poveži s označenim mjestom")!.click(); });
    expect(host.textContent).toContain("Veza se ne sprema i student je ne vidi.");
    expect(host.textContent).toContain("„metodi”");
    act(() => { button("Pokaži povezano mjesto")!.click(); });
    expect(onShow).toHaveBeenCalledWith(range);
    act(() => { button("Ukloni vezu")!.click(); });
    expect(button("Poveži s označenim mjestom")).toBeDefined();
    expect(fetch).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("asks for a selection first when nothing is selected", () => {
    const { host, root, button } = mount({});
    act(() => { button("Poveži s označenim mjestom")!.click(); });
    expect(host.textContent).toContain("Označite novo mjesto u tekstu");
    act(() => root.unmount());
  });
});
