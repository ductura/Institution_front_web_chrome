// @vitest-environment jsdom
// ED-OGL-26: what counts as a change since the last submission, read against real documents: every block with words, footnotes and
// citations included; which submission is the last one; and what is said when it cannot be read. Synthetic text only.
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";

const reads = vi.hoisted(() => ({ versions: vi.fn(), version: vi.fn() }));
vi.mock("@/client/time-machine", () => ({ readTimeMachineVersions: reads.versions, readTimeMachineVersion: reads.version }));

import { goToNextSubmittedChange, readSubmittedChanges } from "./next-submitted-change";

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const SOURCE = "0000000a-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
/** The fixture with every atom, and a numbered item, a footnote and a citation, none of which the review model has words for. */
const DOCUMENT = JSON.stringify({
  ...FIXTURE_V4,
  sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Prezime", given: "Ime" }], year: 2020, title: "Izvor", place: "Mjesto", publisher: "Nakladnik" }],
  nodes: [...FIXTURE_V4.nodes,
    { type: "orderedItem", id: id(20), children: [{ type: "text", text: "Prvi korak.", marks: [] }] },
    { type: "paragraph", id: id(21), children: [{ type: "text", text: "S bilješkom", marks: [] }, { type: "footnote", text: "Stara bilješka." }] },
    { type: "paragraph", id: id(22), children: [{ type: "text", text: "S navodom ", marks: [] }, { type: "citation", sourceId: SOURCE, locator: "12" }] },
  ],
});
const sent = (revision: number) => ({ kind: "submission", revision, savedMinute: "2026-12-05T11:20:00.000Z" });
const point = (revision: number) => ({ kind: "checkpoint", revision, savedMinute: "2026-12-06T11:20:00.000Z" });

const made: Editor[] = [];
beforeEach(() => {
  reads.versions.mockResolvedValue({ kind: "ready", versions: [sent(3)] });
  reads.version.mockResolvedValue({ kind: "ready", revision: 3, document: DOCUMENT });
});
afterEach(() => { while (made.length) made.pop()!.destroy(); vi.clearAllMocks(); });

/** The work now: the submitted document with `from` rewritten to `to`. */
function workWith(from = "", to = "") {
  if (from) expect(DOCUMENT.split(from)).toHaveLength(2);
  const editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV4(),
    content: canonicalToTiptapV4(JSON.parse(DOCUMENT.replace(from, to))),
  });
  made.push(editor);
  return editor;
}

describe("what counts as a change", () => {
  it("finds none in the submitted text itself, and writes nothing", async () => {
    const editor = workWith();
    const before = editor.getJSON();
    const transaction = vi.fn();
    editor.on("transaction", transaction);
    expect(await readSubmittedChanges(editor, "d")).toMatchObject({ kind: "ready", label: "Predaja 1", changes: [], added: [], removed: [] });
    expect(transaction).not.toHaveBeenCalled();
    expect(editor.getJSON()).toEqual(before);
  });

  it.each([
    ["a numbered item", "Prvi korak.", "Drugi korak.", id(20)],
    ["a box", "konačan skup je ograničen", "konačan skup ima maksimum", id(5)],
    ["a line of code", "return sum(xs)", "return max(xs)", id(4)],
    ["a table cell", "340", "341", id(7)],
    ["the title of an image", "Kompostište u dvorištu", "Kompostište u vrtu", id(8)],
    ["a formula", "x_i\"", "y_i\"", id(3)],
    ["a footnote", "Stara bilješka.", "Nova bilješka.", id(21)],
    ["the page of a citation", "\"locator\":\"12\"", "\"locator\":\"13\"", id(22)],
  ])("sees %s", async (_what, from, to, block) => {
    const result = await readSubmittedChanges(workWith(from, to), "d");
    if (result?.kind !== "ready") throw new Error("not read");
    expect(result.changes.map((change) => change.block?.id)).toEqual([block]);
    expect(result.changes[0]!.before).not.toBe("");
    expect(result.changes[0]!.after).not.toBe("");
    expect(result.added.map((one) => one.id)).toEqual([block]);
  });

  it("steps over a changed box and a changed table without stopping on either", async () => {
    const editor = workWith("konačan skup je ograničen", "konačan skup ima maksimum");
    const table = editor.state.doc.content.content.find((node) => node.type.name === "table")!;
    let at = -1;
    editor.state.doc.forEach((node, pos) => { if (node === table) at = pos; });
    editor.view.dispatch(editor.state.tr.setNodeAttribute(at, "title", "Drugi naslov"));
    editor.commands.setTextSelection(1);
    const walk = async (direction: 1 | -1) => [await goToNextSubmittedChange(editor, "d", direction), await goToNextSubmittedChange(editor, "d", direction)];
    expect(await walk(1)).toEqual(["Promjena 1 od 2", "Promjena 2 od 2"]);
    expect(editor.state.selection.from).toBe(at);
    expect(await walk(-1)).toEqual(["Promjena 1 od 2", "Promjena 2 od 2"]);
  });
});

describe("which submission, and when there is none", () => {
  it("reads the newest submission, not a later point of the history", async () => {
    reads.versions.mockResolvedValue({ kind: "ready", versions: [point(9), sent(3), sent(7), point(5)] });
    expect(await readSubmittedChanges(workWith(), "d")).toMatchObject({ kind: "ready", label: "Predaja 2" });
    expect(reads.version).toHaveBeenCalledExactlyOnceWith("d", 7);
  });

  it.each([["after", false], ["before", true]])("names the submission when a point of the same revision is listed %s it", async (_where, first) => {
    const same = [sent(7), { ...point(7), name: "Moja točka" }];
    reads.versions.mockResolvedValue({ kind: "ready", versions: [...(first ? same.toReversed() : same), sent(3)] });
    expect(await readSubmittedChanges(workWith(), "d")).toMatchObject({ kind: "ready", label: "Predaja 2" });
    expect(reads.version).toHaveBeenCalledExactlyOnceWith("d", 7);
  });

  it("says the work was never sent only when the whole history says so", async () => {
    reads.versions.mockResolvedValue({ kind: "ready", versions: [point(9)] });
    expect(await readSubmittedChanges(workWith(), "d")).toMatchObject({ kind: "notice", unsent: true });
    reads.versions.mockResolvedValue({ kind: "ready", versions: [point(9)], more: true });
    expect(await readSubmittedChanges(workWith(), "d")).toEqual({ kind: "notice", message: "Prethodno slanje nije dostupno za usporedbu." });
    expect(reads.version).not.toHaveBeenCalled();
  });

  it("asks to sign in again when either read finds the session over", async () => {
    const signIn = { kind: "notice", message: "Sesija je istekla. Prijavite se ponovno." };
    reads.version.mockResolvedValue({ kind: "signedOut" });
    expect(await readSubmittedChanges(workWith(), "d")).toEqual(signIn);
    reads.versions.mockResolvedValue({ kind: "signedOut" });
    expect(await readSubmittedChanges(workWith(), "d")).toEqual(signIn);
  });

  it.each([
    ["missing", { kind: "notFound" }],
    ["not JSON", { kind: "ready", revision: 3, document: "{" }],
    ["not a document", { kind: "ready", revision: 3, document: "{}" }],
  ])("does not compare with a snapshot that is %s", async (_what, answer) => {
    reads.version.mockResolvedValue(answer);
    expect(await readSubmittedChanges(workWith(), "d")).toEqual({ kind: "notice", message: "Prethodno slanje nije dostupno za usporedbu." });
  });
});