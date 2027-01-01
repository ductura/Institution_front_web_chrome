// @vitest-environment jsdom
import { webcrypto } from "node:crypto";
import { Editor } from "@tiptap/core";
import { NodeSelection, Plugin, TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { chartLink } from "./chart-link";
import { chartPng } from "./table-chart";
import { uploadWorkImage } from "../image/upload-work-image";
import { tableHr } from "./messages.hr";
import { chartSourceTable, chartTableNumber, linkedChartTable, useTableChart } from "./useTableChart";

const toast = vi.hoisted(() => vi.fn());
vi.mock("../../student/toast/StudentToasts", () => ({ useStudentToast: () => toast }));
vi.mock("../image/upload-work-image", () => ({ uploadWorkImage: vi.fn() }));
vi.mock("./table-chart", async (original) => ({
  ...await original<typeof import("./table-chart")>(),
  chartPng: vi.fn(async () => new Blob([], { type: "image/png" })),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps later edits, selection and focus when a chart upload completes", async () => {
  const tableId = "00000000-0000-4000-8000-000000000001";
  const workId = "00000000-0000-4000-8000-000000000002";
  type UploadResult = Awaited<ReturnType<typeof uploadWorkImage>>;
  let finishUpload!: (result: UploadResult) => void;
  const upload = new Promise<UploadResult>((resolve) => { finishUpload = resolve; });
  vi.mocked(uploadWorkImage).mockReturnValueOnce(upload);
  const element = document.createElement("div");
  const mount = document.createElement("div");
  const otherControl = document.createElement("button");
  document.body.append(element, mount, otherControl);
  const editor = new Editor({
    element,
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: tableId, rows: [["A", "1"]], header: false, stripes: false, landscape: false } },
      { type: "paragraph", content: [{ type: "text", text: "Nastavak" }] },
    ] },
  });
  const root = createRoot(mount);
  const onTransaction = vi.fn();
  try {
    let makeChart!: ReturnType<typeof useTableChart>;
    function Harness() {
      makeChart = useTableChart(editor, workId, 4);
      return null;
    }
    await act(async () => { root.render(createElement(Harness)); });
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, 0)));
    const pending = makeChart("bar", tableId);
    await vi.waitFor(() => expect(uploadWorkImage).toHaveBeenCalledOnce());

    const end = editor.state.doc.content.size - 1;
    editor.view.dispatch(editor.state.tr.insertText(" rada", end));
    const updated = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(updated, 2, 6)));
    otherControl.focus();
    editor.on("transaction", onTransaction);

    finishUpload({ ok: true, value: { attachmentId: workId, attachmentSha256: "a".repeat(64) } });
    await pending;

    expect(editor.state.doc.content.content.map((node) => node.type.name)).toEqual(["table", "image", "paragraph"]);
    expect(editor.state.doc.lastChild?.textContent).toBe("Nastavak rada");
    expect(editor.state.selection).toBeInstanceOf(TextSelection);
    expect(editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to)).toBe("Nast");
    expect(document.activeElement).toBe(otherControl);
    expect(onTransaction.mock.calls[0]?.[0].transaction.scrolledIntoView).toBe(false);
  } finally {
    await act(async () => { root.unmount(); });
    editor.destroy();
    element.remove();
    mount.remove();
    otherControl.remove();
  }
});

it("reads the table number only from the source a chart was given", () => {
  expect(chartTableNumber(tableHr.chartSource(12))).toBe(12);
  expect(chartTableNumber("Izvor: DZS, Tablica 2")).toBeNull();
  expect(chartTableNumber(null)).toBeNull();
});

it("draws a chart anew in its place, keeping the person's caption and width", async () => {
  const tableId = "00000000-0000-4000-8000-000000000001";
  const workId = "00000000-0000-4000-8000-000000000002";
  vi.mocked(uploadWorkImage).mockResolvedValueOnce({ ok: true, value: { attachmentId: workId, attachmentSha256: "b".repeat(64) } });
  const element = document.createElement("div");
  const mount = document.createElement("div");
  document.body.append(element, mount);
  const editor = new Editor({
    element,
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: tableId, rows: [["A", "1"]], header: false, stripes: false, landscape: false } },
      { type: "image", attrs: { nodeId: "00000000-0000-4000-8000-000000000003", attachmentId: workId, attachmentSha256: "a".repeat(64),
        title: "Moj naslov", source: tableHr.chartSource(1), widthPercent: 60, align: "left", landscape: false } },
      { type: "paragraph" },
    ] },
  });
  const root = createRoot(mount);
  try {
    let makeChart!: ReturnType<typeof useTableChart>;
    function Harness() {
      makeChart = useTableChart(editor, workId, 4);
      return null;
    }
    await act(async () => { root.render(createElement(Harness)); });
    const picture = editor.state.doc.child(1);
    const at = editor.state.doc.child(0).nodeSize;
    const table = chartSourceTable(editor.state.doc, picture.attrs.source);
    expect(table).toEqual({ id: tableId, number: 1 });

    await makeChart("line", table!.id, { node: picture, at });

    expect(editor.state.doc.content.content.map((node) => node.type.name)).toEqual(["table", "image", "paragraph"]);
    expect(editor.state.doc.child(1).attrs).toMatchObject({ nodeId: picture.attrs.nodeId, attachmentSha256: "b".repeat(64), title: "Moj naslov", widthPercent: 60, align: "left" });
  } finally {
    await act(async () => { root.unmount(); });
    editor.destroy();
    element.remove();
    mount.remove();
  }
});

const firstId = "00000000-0000-4000-8000-000000000011";
const linkedId = "00000000-0000-4000-8000-000000000012";
const pictureId = "00000000-0000-4000-8000-000000000013";
const attachmentId = "00000000-0000-4000-8000-000000000014";
const work = "00000000-0000-4000-8000-000000000015";
const linkedRows = [["Grad", "Broj"], ["Ogledni", "7"]];
const oldLink = { tableId: linkedId, kind: "bar", tableSha256: "0".repeat(64) };
const saved = { ok: true, value: { attachmentId: "00000000-0000-4000-8000-000000000017", attachmentSha256: "b".repeat(64) } } as const;

async function withV5(run: (editor: Editor, draw: ReturnType<typeof useTableChart>) => Promise<void>) {
  toast.mockClear();
  vi.stubGlobal("crypto", webcrypto);
  // vmForks clones plain JSON into the host realm. Keep this fixture in the
  // validator's realm, as in the browser, without replacing the validator.
  if (Object.getPrototypeOf(structuredClone({})) !== Object.prototype) {
    vi.stubGlobal("structuredClone", (value: unknown) => value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
  }
  vi.mocked(uploadWorkImage).mockReset().mockResolvedValue(saved);
  vi.mocked(chartPng).mockClear();
  const element = document.createElement("div");
  const mount = document.createElement("div");
  document.body.append(element, mount);
  const root = createRoot(mount);
  const editor = new Editor({
    element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: firstId, rows: [["A", "1"]], header: false, stripes: false, landscape: false } },
      { type: "table", attrs: { nodeId: linkedId, rows: linkedRows, header: true, stripes: false, landscape: false } },
      { type: "image", attrs: { nodeId: pictureId, attachmentId, attachmentSha256: "a".repeat(64),
        title: "Moj naslov", alt: "Ogledni grad", source: tableHr.chartSource(1), chartSource: oldLink,
        widthPercent: 60, align: "left", landscape: false } },
      { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000016" } },
    ] },
  });
  try {
    let draw!: ReturnType<typeof useTableChart>;
    function Harness() {
      draw = useTableChart(editor, work, 5);
      return null;
    }
    await act(async () => { root.render(createElement(Harness)); });
    expect(uploadWorkImage).not.toHaveBeenCalled();
    await run(editor, draw);
  } finally {
    await act(async () => { root.unmount(); });
    editor.destroy();
    element.remove();
    mount.remove();
    vi.unstubAllGlobals();
  }
}

it("rejects a malformed source hash in the same v5 projection", () => withV5(async (editor) => {
  const picture = editor.state.doc.child(2);
  editor.view.dispatch(editor.state.tr.setNodeMarkup(2, undefined, {
    ...picture.attrs, chartSource: { ...oldLink, tableSha256: "invalid" },
  }));
  const result = tiptapToCanonicalV5(editor.getJSON());
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.errors).toContainEqual(expect.objectContaining({ code: "IMAGE_CHART_SOURCE_INVALID" }));
}));

it("records a validated v5 chart link when inserting a picture", () => withV5(async (editor, draw) => {
  await draw("bar", linkedId);
  expect(uploadWorkImage).toHaveBeenCalledOnce();
  expect(toast).toHaveBeenCalledWith(tableHr.chartDone);
  expect(editor.state.doc.childCount).toBe(5);
  expect(editor.state.doc.child(2).attrs.chartSource).toEqual(await chartLink("bar", linkedId, true, linkedRows));
  expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(true);
}));

it("keeps the table and never rewrites a manual description that resembles a trend", () => withV5(async (editor, draw) => {
  const table = editor.state.doc.child(1);
  await draw("bar", linkedId);
  expect(editor.state.doc.child(1).eq(table)).toBe(true);
  const picture = editor.state.doc.child(2);
  expect(picture.attrs.alt).toBeNull();
  const alt = tableHr.chartTrendIntro + " Niz 1: samo jedna vrijednost.";
  editor.view.dispatch(editor.state.tr.setNodeMarkup(2, undefined, { ...picture.attrs, alt }));
  const rows = [...linkedRows, ["Drugi", "12"]];
  editor.view.dispatch(editor.state.tr.setNodeMarkup(1, undefined, { ...table.attrs, rows }));
  await draw("line", linkedId, { node: editor.state.doc.child(2), at: 2 });
  expect(toast).toHaveBeenCalledWith(tableHr.chartRedrawn);
  expect(editor.state.doc.child(1).attrs.rows).toEqual(rows);
  expect(editor.state.doc.child(2).attrs.alt).toBe(alt);
  expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(true);
}));

it("does not render or upload another table when the action still names the old number", () => withV5(async (editor, draw) => {
  const before = editor.state.doc;
  const picture = before.child(2);
  const advertised = chartSourceTable(before, picture.attrs.source);
  expect(advertised).toEqual({ id: firstId, number: 1 });
  await draw("line", advertised!.id, { node: picture, at: 2 });
  expect(chartPng).not.toHaveBeenCalled();
  expect(uploadWorkImage).not.toHaveBeenCalled();
  expect(editor.state.doc).toBe(before);
  expect(toast).toHaveBeenCalledWith(tableHr.chartChanged, "error");
}));

it.each(["insert", "replace"])("reports a rejected chart %s even after upload", (action) => withV5(async (editor, draw) => {
  editor.registerPlugin(new Plugin({ filterTransaction: (tr) => !tr.docChanged }));
  const before = editor.state.doc;
  await draw("line", linkedId, action === "replace" ? { node: before.child(2), at: 2 } : undefined);
  expect(uploadWorkImage).toHaveBeenCalledOnce();
  expect(editor.state.doc).toBe(before);
  expect(toast).toHaveBeenCalledOnce();
  expect(toast).toHaveBeenCalledWith(tableHr.chartFailed, "error");
}));

it("refreshes the linked table despite renumbering and preserves the author's image fields", () => withV5(async (editor, draw) => {
  const before = editor.state.doc;
  const target = linkedChartTable(before, before.child(2).attrs.chartSource);
  expect(target).toEqual({ id: linkedId, number: 2, at: 1 });
  await draw("line", target!.id, { node: before.child(2), at: 2 });
  expect(toast).toHaveBeenCalledWith(tableHr.chartRedrawn);
  expect(vi.mocked(chartPng).mock.calls[0]?.[1]).toMatchObject({ labels: ["Ogledni"], series: [{ values: [7] }] });
  expect(uploadWorkImage).toHaveBeenCalledOnce();
  expect(editor.state.doc.child(2).attrs).toMatchObject({
    nodeId: pictureId, source: tableHr.chartSource(2), chartSource: await chartLink("line", linkedId, true, linkedRows),
    title: "Moj naslov", alt: "Ogledni grad", widthPercent: 60, attachmentSha256: "b".repeat(64),
  });
  expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(true);
  editor.commands.undo();
  expect(editor.state.doc.eq(before)).toBe(true);
}));

it("never guesses an absent v5 link or falls back to another table with the same number", () => withV5(async (editor, draw) => {
  const picture = editor.state.doc.child(2);
  editor.view.dispatch(editor.state.tr.delete(1, 2));
  await draw("bar", linkedId, { node: picture, at: 1 });
  editor.view.dispatch(editor.state.tr.setNodeMarkup(1, undefined, { ...picture.attrs, chartSource: null }));
  await draw("bar", firstId, { node: editor.state.doc.child(1), at: 1 });
  expect(chartPng).not.toHaveBeenCalled();
  expect(uploadWorkImage).not.toHaveBeenCalled();
}));

it("does not upload a PNG whose table changed during rendering", () => withV5(async (editor, draw) => {
  vi.mocked(chartPng).mockImplementationOnce(async () => {
    editor.view.dispatch(editor.state.tr.setNodeMarkup(1, undefined, { ...editor.state.doc.child(1).attrs, rows: [["Novi", "3"]] }));
    return new Blob([], { type: "image/png" });
  });
  await draw("line", linkedId, { node: editor.state.doc.child(2), at: 2 });
  expect(chartPng).toHaveBeenCalledOnce();
  expect(uploadWorkImage).not.toHaveBeenCalled();
  expect(editor.state.doc.child(2).attrs.chartSource).toEqual(oldLink);
}));

it.each(["table", "picture"])("does not replace the chart after its %s changes during upload", (what) => withV5(async (editor, draw) => {
  vi.mocked(uploadWorkImage).mockImplementationOnce(async () => {
    if (what === "table") editor.view.dispatch(editor.state.tr.delete(1, 2));
    else editor.view.dispatch(editor.state.tr.setNodeMarkup(2, undefined, { ...editor.state.doc.child(2).attrs, title: "Promijenjen" }));
    return saved;
  });
  await draw("bar", linkedId, { node: editor.state.doc.child(2), at: 2 });
  expect(uploadWorkImage).toHaveBeenCalledOnce();
  expect(editor.state.doc.child(what === "table" ? 1 : 2).attrs).toMatchObject({
    title: what === "table" ? "Moj naslov" : "Promijenjen", attachmentSha256: "a".repeat(64), chartSource: oldLink,
  });
}));

it.each([
  ["a row of text above numbers", [["Mjesec", "Masa"], ["Siječanj", "12"]], true],
  ["a first row with numbers", [["Siječanj", "12"], ["Veljača", "14"]], false],
])("marks the header of an unmarked table only for %s", async (_, rows, header) => {
  const tableId = "00000000-0000-4000-8000-000000000001";
  vi.stubGlobal("crypto", webcrypto);
  vi.mocked(uploadWorkImage).mockResolvedValueOnce({ ok: true, value: { attachmentId: tableId, attachmentSha256: "a".repeat(64) } });
  const element = document.createElement("div"), mount = document.createElement("div");
  document.body.append(element, mount);
  const editor = new Editor({
    element,
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV5(),
    content: { type: "doc", content: [
      { type: "table", attrs: { nodeId: tableId, rows, header: false, stripes: false, landscape: false } },
      { type: "paragraph" },
    ] },
  });
  const root = createRoot(mount);
  try {
    let makeChart!: ReturnType<typeof useTableChart>;
    function Harness() {
      makeChart = useTableChart(editor, tableId, 5);
      return null;
    }
    await act(async () => { root.render(createElement(Harness)); });
    await act(async () => { await makeChart("bar", tableId); });
    expect(editor.state.doc.child(1).type.name).toBe("image");
    expect(editor.state.doc.child(0).attrs.header).toBe(header);
    expect(editor.state.doc.child(0).attrs.nodeId).toBe(tableId);
    expect(editor.state.doc.child(1).attrs.chartSource.tableId).toBe(tableId);
    // One undo takes the chart and the mark together.
    editor.commands.undo();
    expect(editor.state.doc.childCount).toBe(2);
    expect(editor.state.doc.child(0).attrs.header).toBe(false);
  } finally {
    await act(async () => { root.unmount(); });
    editor.destroy();
    element.remove();
    mount.remove();
    vi.unstubAllGlobals();
  }
});
