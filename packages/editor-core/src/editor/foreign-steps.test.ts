// IP-3: what another writer saved enters the sheet, and what the sheet does with it. One test for each attack of the plan
// (Ductus#2083, c.8046546240) and each condition of its two reviews. Invented text and ids only.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Editor } from "@tiptap/core";
import { undo, undoDepth } from "@tiptap/pm/history";
import { Slice, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type Transaction } from "@tiptap/pm/state";
import { AddMarkStep, ReplaceStep, type Step } from "@tiptap/pm/transform";
import { getVersion, sendableSteps } from "prosemirror-collab";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { digestCanonicalDocumentV2, replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, type BuiltSegment } from "./capture";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { confirmOwnSteps, foreignPart, isForeign, readForeignSteps, receiveForeignSteps, simultaneousPlugins } from "./foreign-steps";
import { nodeIdFixesOf } from "./identity";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { NO_OBSERVATION, recordWithSource, SourceObserver } from "./source";

type Version = 4 | 5;
const ID = (letter: string) => `${letter.repeat(8)}-0000-4000-8000-${letter.repeat(12)}`;
const SOURCE = { id: ID("f"), type: "book", title: "Probna", year: 2021, authors: [{ kind: "person", family: "Probić", given: "Ana" }], place: "Zagreb", publisher: "Probna naklada" };
const text = (value: string) => ({ type: "text", text: value });
const paragraph = (letter: string, ...content: object[]) => ({ type: "paragraph", attrs: { nodeId: ID(letter) }, content });
const WORK = { type: "doc", attrs: { sources: [SOURCE] }, content: [
  paragraph("a", text("Prvi odlomak.")),
  paragraph("b", text("Drugi "), { type: "citation", attrs: { sourceId: SOURCE.id, locator: null } }, text(" odlomak.")),
  paragraph("c", text("Treći odlomak.")),
] };

const open: Editor[] = [];
afterEach(() => { for (const editor of open.splice(0)) editor.destroy(); });

function bare(version: Version, content: object = WORK, onUpdate = () => {}): Editor {
  const editor = new Editor({
    element: null, enableCoreExtensions: V4_CORE_EXTENSIONS, content, onUpdate,
    extensions: version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4(),
  });
  open.push(editor);
  return editor;
}

/** One writer's sheet as the app would open it for writing together, recorded as `LocalDocument` records it. */
function sheet(version: Version = 5, { together = true, content = WORK as object, observer = new SourceObserver() } = {}) {
  let updates = 0;
  const editor = bare(version, content, () => { updates += 1; });
  const plugins = editor.extensionManager.plugins;
  editor.view.updateState(editor.state.reconfigure({ plugins: together ? simultaneousPlugins(plugins, "ana") : plugins }));
  const recorder = new EvidenceRecorder(undefined, version);
  const sources: (string | null)[] = [];
  let at = 1_800_000_000_000;
  editor.on("transaction", ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
    const all = [transaction, ...appendedTransactions];
    if (all.some((tr) => tr.docChanged)) sources.push(recordWithSource(recorder, all, observer.take(all), at += 100));
  });
  const edit = (change: (tr: Transaction) => Transaction) => editor.view.dispatch(change(editor.state.tr));
  const segments = async (head: BuiltSegment | null = null) => {
    recorder.close();
    const out: BuiltSegment[] = [];
    for (;;) {
      const last = out.at(-1) ?? head;
      const built = await recorder.takeSegment({
        documentId: "rad", sessionId: "sesija", segmentId: `segment-${out.length}`, evidenceProfileId: "profil",
        sequenceFrom: (last?.segment.sequenceTo ?? 0) + 1, predecessorSegmentHash: last?.sha256 ?? null,
      });
      if (built === null) return out;
      out.push(built);
    }
  };
  return { editor, recorder, sources, edit, segments, updates: () => updates, blocks: () => editor.state.doc.children };
}

const canonical = (doc: PmNode, version: Version) => {
  const out = (version === 5 ? tiptapToCanonicalV5 : tiptapToCanonicalV4)(doc.toJSON());
  if (!out.ok) throw new Error("the sheet holds no valid document");
  return out.doc as unknown as JcsJsonValue;
};
const digest = async (doc: PmNode, version: Version) => (await digestCanonicalDocumentV2(canonical(doc, version))).sha256;

/** What another writer saved after `edits` on `content`, as the server hands it over: written events. */
async function saved(version: Version, ...edits: ((tr: Transaction) => Transaction)[]) {
  const other = sheet(version, { together: false });
  for (const change of edits) other.edit(change);
  const built = await other.segments();
  return { events: built.flatMap(({ segment }) => segment.events as { steps: unknown }[]), built, doc: other.editor.state.doc };
}

/** Puts written events into `writer`'s sheet, whose confirmed document is `confirmed`. */
function receive(writer: ReturnType<typeof sheet>, events: readonly { steps: unknown }[], confirmed: PmNode, version: Version = 5) {
  const read = readForeignSteps(confirmed, version, events);
  if (!read.ok) throw new Error("refused");
  expect(receiveForeignSteps(writer.editor, read.steps)).toBe("received");
  return read;
}
const at = (doc: PmNode, index: number) => { let pos = 0; for (let i = 0; i < index; i++) pos += doc.child(i).nodeSize; return pos; };

// Every source file of the repository, new ones too, so no folder has to be named here. Left out: tests, and docs/ (samples, never built).
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const read = (path: string) => readFileSync(`${ROOT}${path}`, "utf8");
const sourceFiles = () => execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, maxBuffer: 1 << 28 }).toString().split("\0")
  .filter((path) => /\.[cm]?[jt]sx?$/.test(path) && !/\.(test|spec)\./.test(path) && !path.startsWith("docs/") && existsSync(`${ROOT}${path}`));

// What writing together needs, by name or by module. A file that passes it on under another name has to name it first.
const TOGETHER = /\b(receiveForeignSteps|simultaneousPlugins|UnsentChanges|UnsentKeeper|openUnsent|writeUnsent|prosemirror-collab)\b|(^|\/)(foreign-steps|unsent-changes|unsent-keeper|unsent-rows|unsent-test-kit)(\.[jt]s)?$/;
/** The names and texts of the code that switch writing together on; a comment may name them. */
function writesTogether(path: string, code: string): string[] {
  if (!/receiveForeignSteps|simultaneousPlugins|Unsent|prosemirror-collab|foreign-steps|unsent-/.test(code)) return [];
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if ((ts.isIdentifier(node) || ts.isStringLiteralLike(node)) && TOGETHER.test(node.text)) found.push(node.text);
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile(path, code, ts.ScriptTarget.Latest, false, /x$/.test(path) ? ts.ScriptKind.TSX : undefined));
  return found;
}

describe("no page writes together before IP-12a: until then undo of an insertion takes the text another put in it away", () => {
  const EDITOR = "packages/editor-core/src/editor";
  const JOURNAL = "packages/editor-core/src/journal";
  /** The changes, the place on the device that keeps them (IP-5), and the kit of its tests. */
  const MAKERS = [`${EDITOR}/foreign-steps.ts`, `${EDITOR}/unsent-changes.ts`, ...["atomic-dexie-journal", "unsent-keeper", "unsent-rows", "unsent-test-kit"].map((file) => `${JOURNAL}/${file}.ts`)];

  it("nothing in the repository uses it but the files that make it and the entry that exports it", () => {
    const users = sourceFiles().filter((path) => !MAKERS.includes(path)).map((path) => [path, writesTogether(path, read(path))] as const).filter(([, found]) => found.length > 0);
    expect(users, "IP-12a has to come first").toEqual([[`${EDITOR}/index.ts`, ["./foreign-steps"]]]);
  });

  it("the files read include every folder with pages and every package", () => {
    const files = sourceFiles();
    for (const path of ["packages/app/app/layout.tsx", `${EDITOR}/foreign-steps.ts`, "src/components/editor/LocalDocument.tsx"]) expect(files).toContain(path);
    expect(files.filter((path) => /\/page\.tsx$/.test(path)).length).toBeGreaterThan(100);
    for (const folder of ["packages/app/app/", "packages/app/src/", "packages/ui/", "packages/lekta/", "catalog/", "src/"]) expect(files.some((path) => path.startsWith(folder)), folder).toBe(true);
  });

  it.each([
    ["a direct import", 'import { receiveForeignSteps } from "@/editor";'],
    ["a use through the whole entry", 'import * as editor from "@/editor"; editor.simultaneousPlugins([], "ana");'],
    ["a use by a key", 'const { ["receiveForeignSteps"]: take } = await import("@/editor");'],
    ["a helper that passes it on under another name", 'export { simultaneousPlugins as sheetPlugins } from "@/editor";'],
    ["the module itself, whole", 'export * from "../../packages/editor-core/src/editor/foreign-steps";'],
    ["the waiting changes built on it", 'import { UnsentChanges } from "../../packages/editor-core/src/editor/unsent-changes";'],
    ["the place that keeps them", 'import { UnsentKeeper } from "@/lib/journal/unsent-keeper";'],
    ["the journal asked for them", "const kept = await journal.openUnsent(id, at);"],
    ["the library directly", 'import { collab } from "prosemirror-collab";'],
    ["code after an address or between marks of a comment in a text", 'const a = "https://x"; simultaneousPlugins(); const g = "src/**/*.ts";'],
    ["a use in the markup of a page", "export default () => <Sheet plugins={simultaneousPlugins([], id)} />;"],
  ])("finds %s", (_, code) => { expect(writesTogether("packages/app/app/(host)/page.tsx", code)).not.toEqual([]); });

  it("a comment may name it", () => {
    expect(writesTogether("a.ts", "// receiveForeignSteps\n/* simultaneousPlugins, prosemirror-collab */ const a = 1;")).toEqual([]);
  });
});

describe("the editor's own plugins and another writer's change", () => {
  const speaks = (plugin: Plugin) => Boolean(plugin.spec.appendTransaction ?? plugin.spec.filterTransaction);
  const name = (plugin: Plugin) => (plugin as unknown as { key: string }).key.replace(/\$\d*$/, "");

  it.each([4, 5] as const)("every plugin that appends or holds back is wrapped, by name, and the others stay the same objects (v%i)", (version) => {
    const plugins = bare(version).extensionManager.plugins;
    const wrapped = simultaneousPlugins(plugins, "ana");
    expect(plugins.filter(speaks).map(name).sort()).toEqual(version === 5 ? [...PLUGINS, "fitKeptAttrs"].sort() : PLUGINS);
    plugins.forEach((plugin, i) => expect(wrapped[i] === plugin, name(plugin)).toBe(!speaks(plugin)));
    expect(wrapped.map(name)).toEqual([...plugins.map(name), "collab"]);
  });

  it("no plugin outside these files appends or holds back, so a new one cannot pass unnoticed", () => {
    const found = sourceFiles().filter((path) => /\b(appendTransaction|filterTransaction)\b\s*[:(]/.test(read(path)));
    expect(found.sort()).toEqual([
      ...["block-marker", "citation", "extensions-v4", "extensions-v5", "find-replace", "foreign-steps", "identity", "storable-input", "text-block"].map((file) => `packages/editor-core/src/editor/${file}.ts`),
      "packages/editor-core/src/outline/sentence-move.ts",
      // Added while an isolated edit is open, and meant to hold another writer's change back too.
      "src/components/editor/isolated-edit.ts",
    ]);
  });

  it("a plugin that appends and was added later is refused before anything changes", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const writer = sheet();
    writer.editor.registerPlugin(new Plugin({ appendTransaction: () => null }));
    const before = writer.editor.state.doc;
    expect(() => receive(writer, events, before)).toThrow("outside simultaneousPlugins");
    expect(writer.editor.state.doc).toBe(before);
  });
});

describe("only the object says whose a change is", () => {
  it("another writer's change stays foreign with this writer's marks on it; this writer's own is recorded with false ones", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const writer = sheet();
    const seen: boolean[] = [];
    writer.editor.on("transaction", ({ transaction }) => { seen.push(isForeign(transaction)); });
    receive(writer, events, writer.editor.state.doc);
    expect(writer.sources).toEqual([null]);
    for (const key of ["foreign", "trialRemote", "rebased", "addToHistory", "preventUpdate"]) writer.edit((tr) => tr.insertText("moje ", 1).setMeta(key, key === "addToHistory" ? false : true));
    expect(seen).toEqual([true, false, false, false, false, false]);
    expect(writer.sources.slice(1)).toEqual(Array(5).fill("unattributed"));
    const [built] = await writer.segments();
    expect(JSON.stringify(built!.segment.events)).not.toContain("Tuđe");
    expect(JSON.stringify(built!.segment.events).match(/moje /g)).toHaveLength(5);
  });

  it("it is no edit of this writer: the sheet reports none and undo skips it", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const writer = sheet();
    const zero = writer.editor.state.doc;
    writer.edit((tr) => tr.insertText("Moje. ", at(tr.doc, 2) + 1));
    expect([writer.updates(), undoDepth(writer.editor.state)]).toEqual([1, 1]);
    receive(writer, events, zero);
    expect([writer.updates(), undoDepth(writer.editor.state)]).toEqual([1, 1]);
    undo(writer.editor.state, writer.editor.view.dispatch);
    expect(writer.blocks().map((block) => block.textContent)).toEqual(["Tuđe. Prvi odlomak.", "Drugi  odlomak.", "Treći odlomak."]);
  });

  it("bold switched on for the next letter stays on", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const writer = sheet();
    writer.edit((tr) => tr.setSelection(TextSelection.create(tr.doc, 5)).addStoredMark(tr.doc.type.schema.marks.bold!.create()));
    receive(writer, events, writer.editor.state.doc);
    expect(writer.editor.state.storedMarks?.map((mark) => mark.type.name)).toEqual(["bold"]);
  });
});

describe("the record", () => {
  it("another writer's change between a paste and its record leaves the source of the paste", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const observer = new SourceObserver();
    const writer = sheet(5, { observer });
    const doc = writer.editor.state.doc;
    const event = { type: "paste", isTrusted: true, defaultPrevented: false, clipboardData: { getData: () => "" } } as unknown as ClipboardEvent;
    observer.plugin.props.handlePaste!.call(observer.plugin, writer.editor.view, event, Slice.empty);
    receive(writer, events, doc);
    writer.edit((tr) => tr.insertText("Zalijepljeno. ", 1).setMeta("paste", true).setMeta("uiEvent", "paste"));
    expect(writer.sources).toEqual([null, "paste"]);
  });

  it("goes on from the other's document; typing before and after is never one segment, and only the whole chain replays", async () => {
    const writer = sheet();
    const zero = writer.editor.state.doc;
    writer.edit((tr) => tr.insertText("Moje. ", at(tr.doc, 2) + 1));
    const mine = (await writer.segments())[0]!;
    const confirmed = writer.editor.state.doc;
    // The other writer saves on top of it.
    const other = sheet(5, { together: false, content: confirmed.toJSON() as object });
    other.edit((tr) => tr.insertText("Tuđe. ", 1));
    const [theirs] = await other.segments(mine);
    // The server took ours: nothing waits any more (`confirmOwnSteps` is covered by the trial).
    confirmOwnSteps(writer.editor, sendableSteps(writer.editor.state)!.steps.length);
    receive(writer, theirs!.segment.events as { steps: unknown }[], confirmed);
    writer.edit((tr) => tr.insertText("Opet. ", 1));
    expect(writer.recorder.intact).toBe(true);
    const [after] = await writer.segments(theirs);
    const start = canonical(zero, 5);
    const replayer = createBrowserAcademicReplayer(5);
    const replayed = await replayEvidenceSegmentsV2(start, [mine.segment, theirs!.segment, after!.segment], replayer);
    expect(replayed).toMatchObject({ ok: true, documentSha256: await digest(writer.editor.state.doc, 5) });
    // Without the other's segment the record is refused, loudly; it is never read as this writer's own.
    expect((await replayEvidenceSegmentsV2(start, [mine.segment, after!.segment], replayer)).ok).toBe(false);
  });

  it("two edits around another writer's change that wait together are two segments", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const writer = sheet();
    const zero = writer.editor.state.doc;
    writer.edit((tr) => tr.insertText("A", at(tr.doc, 2) + 1));
    receive(writer, events, zero);
    writer.edit((tr) => tr.insertText("B", at(tr.doc, 2) + 1));
    expect((await writer.segments()).map(({ eventCount }) => eventCount)).toEqual([1, 1]);
  });

  it("for one writer the check stays as strict: a change that starts elsewhere stops the record", () => {
    const writer = sheet();
    writer.edit((tr) => tr.insertText("A", 1));
    const elsewhere = sheet().editor.state.tr.insertText("B", 1);
    expect(() => recordWithSource(writer.recorder, [elsewhere], NO_OBSERVATION, 1_800_000_001_000)).toThrow("gap");
    expect(writer.recorder.intact).toBe(false);
    expect(() => writer.recorder.continueAfter(elsewhere.before, elsewhere.doc)).toThrow("gap");
  });
});

describe("what does not fit is refused whole", () => {
  const good = { stepType: "replace", from: 1, to: 1, slice: { content: [text("Dobro. ")] } };
  const block = (letter: string | null, value: string) => ({
    stepType: "replace", from: 0, to: 0,
    slice: { content: [{ type: "paragraph", attrs: { nodeId: letter === null ? null : ID(letter), variantGroup: null, align: null, indent: 0 }, content: [text(value)] }] },
  });
  it.each<[string, object]>([
    ["a position outside the document", { stepType: "replace", from: 9000, to: 9000, slice: { content: [text("x")] } }],
    ["an unknown kind of step", { stepType: "teleport", from: 1, to: 1 }],
    ["an unknown kind of block", { stepType: "replace", from: 0, to: 0, slice: { content: [{ type: "marquee" }] } }],
    ["a zero character", { stepType: "replace", from: 1, to: 1, slice: { content: [text("a\u0000b")] } }],
    ["half of a pair", { stepType: "replace", from: 1, to: 1, slice: { content: [text("a\ud83d")] } }],
    ["a block with an id the work already has", block("c", "Dvostruka oznaka.")],
    ["a block without an id", block(null, "Bez oznake.")],
  ])("%s, after a good step: the sheet stays as it was", (_, bad) => {
    const writer = sheet();
    const { state } = writer.editor;
    expect(readForeignSteps(state.doc, 5, [{ steps: [good] }]).ok).toBe(true);
    expect(readForeignSteps(state.doc, 5, [{ steps: [good] }, { steps: [bad] }])).toEqual({ ok: false });
    expect(writer.editor.state).toBe(state);
  });

  it("steps read for another document leave the sheet as it was", () => {
    const writer = sheet();
    const { state } = writer.editor;
    const wrong = new ReplaceStep(9000, 9001, state.doc.slice(1, 3));
    expect(receiveForeignSteps(writer.editor, [wrong])).toBe("refused");
    expect(writer.editor.state).toBe(state);
    expect(writer.sources).toEqual([]);
  });

  it("another's bold over a citation leaves the citation bare, so my next mark repairs nothing of theirs", async () => {
    const { events, doc } = await saved(5, (tr) => tr.addMark(at(tr.doc, 1) + 1, at(tr.doc, 2) - 1, tr.doc.type.schema.marks.bold!.create()));
    const writer = sheet();
    receive(writer, events, writer.editor.state.doc);
    expect(await digest(writer.editor.state.doc, 5)).toBe(await digest(doc, 5));
    writer.edit((tr) => tr.addMark(1, 5, tr.doc.type.schema.marks.italic!.create()));
    expect(sendableSteps(writer.editor.state)!.steps.map((step) => step.constructor)).toEqual([AddMarkStep]);
  });

  it.each(["without an id", "with the removed one's id"])("a paragraph another writer removed does not give its id to my paragraph with the same text (%s)", async (how) => {
    const { events } = await saved(5, (tr) => tr.delete(at(tr.doc, 2), at(tr.doc, 3)));
    const writer = sheet();
    const theirs = writer.blocks()[2]!;
    receive(writer, events, writer.editor.state.doc);
    const type = theirs.type;
    writer.edit((tr) => tr.insert(0, type.create(how === "without an id" ? { ...theirs.attrs, nodeId: null } : theirs.attrs, theirs.content)));
    expect(writer.blocks()[0]!.textContent).toBe(theirs.textContent);
    expect(writer.blocks()[0]!.attrs.nodeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(writer.blocks()[0]!.attrs.nodeId).not.toBe(theirs.attrs.nodeId);
  });

  it("after another's new blocks my Enter gives an id only to my block", async () => {
    const { events } = await saved(5, (tr) => tr.split(5), (tr) => tr.insertText("Tuđe. ", at(tr.doc, 1) + 1));
    const writer = sheet();
    receive(writer, events, writer.editor.state.doc);
    const ids = writer.blocks().map((node) => node.attrs.nodeId as string);
    writer.edit((tr) => tr.split(at(tr.doc, 3) + 4));
    const steps = sendableSteps(writer.editor.state)!.steps as Step[];
    expect(steps.flatMap((step) => nodeIdFixesOf(step) ?? [])).toHaveLength(1);
    const now = writer.blocks().map((node) => node.attrs.nodeId as string);
    expect(now.slice(0, 4)).toEqual(ids);
    expect(new Set(now).size).toBe(5);
  });
});

describe("while an isolated edit is open", () => {
  it("another's change waits, and the same steps go in when it closes", async () => {
    const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
    const writer = sheet();
    const key = new PluginKey("isolated-edit");
    writer.editor.registerPlugin(new Plugin({ key, filterTransaction: (tr) => !tr.docChanged }));
    const { doc } = writer.editor.state;
    const read = readForeignSteps(doc, 5, events);
    if (!read.ok) throw new Error("refused");
    expect(receiveForeignSteps(writer.editor, read.steps)).toBe("waiting");
    expect(writer.editor.state.doc).toBe(doc);
    expect(getVersion(writer.editor.state)).toBe(0);
    expect(writer.sources).toEqual([]);
    writer.editor.view.updateState(writer.editor.state.reconfigure({ plugins: writer.editor.state.plugins.filter((plugin) => plugin.spec.key !== key) }));
    expect(receiveForeignSteps(writer.editor, read.steps)).toBe("received");
    expect(writer.editor.state.doc.firstChild!.textContent).toBe("Tuđe. Prvi odlomak.");
    expect(getVersion(writer.editor.state)).toBe(read.steps.length);
  });
});

it("names which steps of the change are the other writer's when this writer's own are taken back and put on again", async () => {
  const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
  const writer = sheet();
  const zero = writer.editor.state.doc;
  writer.edit((tr) => tr.insertText("A", at(tr.doc, 2) + 1));
  writer.edit((tr) => tr.insertText("B", at(tr.doc, 1) + 1));
  let part: ReturnType<typeof foreignPart>;
  let steps = 0;
  writer.editor.on("transaction", ({ transaction }) => { part = foreignPart(transaction); steps = transaction.steps.length; });
  receive(writer, events, zero);
  expect([part, steps]).toEqual([{ from: 2, to: 3, own: [0, 1] }, 5]);
});

it("names the own steps that were put on again when one lost its place", async () => {
  const { events } = await saved(5, (tr) => tr.delete(at(tr.doc, 1), at(tr.doc, 2)));
  const writer = sheet();
  const zero = writer.editor.state.doc;
  writer.edit((tr) => tr.insertText("B", at(tr.doc, 1) + 2));
  writer.edit((tr) => tr.insertText("A", at(tr.doc, 2) + 1));
  let part: ReturnType<typeof foreignPart>;
  writer.editor.on("transaction", ({ transaction }) => { part = foreignPart(transaction); });
  receive(writer, events, zero);
  expect(part).toEqual({ from: 2, to: 3, own: [1] });
});

it("a fault in this writer's own steps is thrown, never answered as a batch that does not fit", async () => {
  const { events } = await saved(5, (tr) => tr.insertText("Tuđe. ", 1));
  const writer = sheet();
  const zero = writer.editor.state.doc;
  writer.edit((tr) => tr.insertText("A", at(tr.doc, 2) + 1));
  const before = writer.editor.state.doc;
  const map = vi.spyOn(ReplaceStep.prototype, "map").mockImplementation(() => { throw new Error("own step"); });
  const read = readForeignSteps(zero, 5, events);
  try {
    if (!read.ok) throw new Error("the batch is good");
    expect(() => receiveForeignSteps(writer.editor, read.steps)).toThrow("own step");
  } finally {
    map.mockRestore();
  }
  expect(writer.editor.state.doc.eq(before)).toBe(true);
});

/** Plugins of the editor that append to a change or can hold one back. */
const PLUGINS = [
  "bulletItemMarker", "citationGuard", "clearDocument", "findReplaceHistory", "headingMarker", "nodeIdentity", "orderedItemMarker",
  // Four without a name of their own: line endings, the shape of tables and what cannot be stored.
  "plugin", "plugin", "plugin", "plugin",
  "provenanceGuard", "quoteMarker", "writingBreak",
];

describe("the paragraph styles another writer set", () => {
  it("are read into a v5 work, removed again, and refused for a v4 work", () => {
    const paragraphStyles = [{ id: "77777777-7777-4777-8777-000000000001", name: "Istaknuto" }];
    const set = [{ steps: [{ stepType: "paragraphStylesSet", paragraphStyles }] }];
    const doc = sheet().editor.state.doc;
    const read = readForeignSteps(doc, 5, set);
    expect(read.ok && read.doc.attrs.paragraphStyles).toEqual(paragraphStyles);
    if (!read.ok) return;
    const removed = readForeignSteps(read.doc, 5, [{ steps: [{ stepType: "paragraphStylesSet", removedSha256: "a".repeat(64) }] }]);
    expect(removed.ok && removed.doc.attrs.paragraphStyles).toBeNull();
    expect(readForeignSteps(sheet(4).editor.state.doc, 4, set)).toEqual({ ok: false });
  });
});
