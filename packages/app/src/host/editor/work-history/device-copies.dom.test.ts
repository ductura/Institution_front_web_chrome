// @vitest-environment jsdom
// The copies of the text of this device in "Povijest rada". Every text is invented.
import { getSchema } from "@tiptap/core";
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createEditorExtensions } from "@/editor/schema";
import { DeviceCopyRows, DeviceCopyView, useDeviceCopies, type DeviceCopy } from "./DeviceCopies";
import { workHistoryHr as t } from "./messages.hr";

const local = vi.hoisted(() => ({ editor: null as unknown, read: null as unknown }));
vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<Record<string, unknown>>()), useLocalEditorIfAny: () => local.editor, useLocalKeptCopies: () => local.read,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const writeText = vi.fn<(text: string) => Promise<void>>();
let root: Root | null = null;
beforeEach(() => {
  local.editor = { schema: getSchema(createEditorExtensions()) };
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

const doc = (...texts: string[]) => ({ schemaVersion: 1, nodes: texts.map((text, i) => ({ type: "paragraph", id: `cccccccc-cccc-4ccc-8ccc-00000000000${i}`, children: [{ type: "text", text, marks: [] }] })) });
const copy = (id: number, more: object = {}, document: unknown = doc(`Tekst ${id}.`, "Drugi odlomak.")) => ({ id, documentId: "rad", document, cause: "REFUSED", localSeq: id, decidedAt: `2026-12-0${id}T09:00:00.000Z`, ...more });

function List({ open }: { open: boolean }) {
  const copies = useDeviceCopies(open);
  const [shown, setShown] = useState<DeviceCopy | null>(null);
  return shown ? h(DeviceCopyView, { copy: shown, format: undefined, onBack: () => setShown(null) })
    : h(DeviceCopyRows, { copies, day: (at: string) => at.slice(0, 10), onOpen: setShown });
}
async function draw(open = true) {
  root ??= createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root!.render(h(List, { open })); });
}
const rows = () => [...document.querySelectorAll("[data-device-copies] li")].map((row) => row.textContent);
const press = (label: string) => act(async () => { [...document.querySelectorAll("button")].find((one) => one.textContent!.includes(label))!.click(); });

it("lists only the replaced texts: one the author kept is not called replaced, before or after the submission", async () => {
  local.read = async () => [copy(4), copy(3, { kept: true }), copy(2, { keep: { document: doc("Tekst 2."), revision: 1 }, kept: true }), copy(1, { keep: { document: doc("Tekst 1."), revision: 1 } })];
  await draw();
  expect(rows()).toEqual([expect.stringContaining(t.deviceSmall("2026-12-04"))]);
});

it("lists a kept text this device has no receipt for, and says no more than that", async () => {
  local.read = async () => [copy(2, { kept: true, unreceived: doc("Zadnji tekst.") }), copy(1)];
  await draw();
  expect(rows()).toEqual([expect.stringContaining(t.deviceKeptSmall("2026-12-02")), expect.stringContaining(t.deviceSmall("2026-12-01"))]);
  expect(document.body.textContent).toContain(t.deviceKeptInfo);
  expect(document.body.textContent).not.toContain("nije dio rada");
  await press(t.deviceKeptSmall("2026-12-02"));
  expect(document.body.textContent).toContain(t.deviceKeptHelp);
  expect(document.body.textContent).not.toMatch(/nije dio rada|zalijepite/u);
  expect(document.querySelector("[role=document]")!.textContent).toContain("Zadnji tekst.");
});

it("shows nothing it has read once the session has ended", async () => {
  local.read = async () => [copy(1)];
  await draw();
  expect(rows()).toHaveLength(1);
  local.read = null;
  await draw();
  expect(document.body.textContent).toBe("");
});

it("reads the device only while the window is open and the work has opened", async () => {
  const read = vi.fn(async () => [copy(1)]);
  local.read = read;
  await draw(false);
  expect(read).not.toHaveBeenCalled();
  local.read = null;
  await draw();
  expect(document.body.textContent).toBe("");
  local.read = read;
  await draw();
  expect(rows()).toHaveLength(1);
});

it("says that the copies cannot be read, and nothing when there are none", async () => {
  local.read = async () => null;
  await draw();
  expect(document.querySelector("[role=alert]")!.textContent).toContain(t.deviceFailed);
  local.read = async () => [];
  await draw();
  expect(document.body.textContent).toBe("");
});

it("says where the copies are when another tab has the work open", async () => {
  local.read = async () => "elsewhere";
  await draw();
  expect(document.body.textContent).toContain(t.deviceElsewhere);
  expect(document.querySelector("[role=alert]")).toBeNull();
});

it("opens a copy for reading and puts its whole text into the clipboard", async () => {
  local.read = async () => [copy(1)];
  await draw();
  await press(t.deviceRow);
  expect(document.querySelector("[role=document]")!.textContent).toContain("Drugi odlomak.");
  await press(t.deviceCopy);
  expect(writeText).toHaveBeenCalledExactlyOnceWith("Tekst 1.\n\nDrugi odlomak.");
  expect(document.querySelector("[role=status]")!.textContent).toBe(t.deviceCopied);
  await press(t.back);
  expect(rows()).toHaveLength(1);
});

it("says when the browser does not take the text", async () => {
  writeText.mockRejectedValue(new Error("denied"));
  local.read = async () => [copy(1)];
  await draw();
  await press(t.deviceRow);
  await press(t.deviceCopy);
  expect(document.querySelector("[role=alert]")!.textContent).toBe(t.deviceNotCopied);
  expect(document.querySelector("[role=status]")).toBeNull();
});

it("says that a copy cannot be shown, with nothing to put into the clipboard", async () => {
  local.read = async () => [copy(1, {}, { schemaVersion: 99, nodes: [] })];
  await draw();
  await press(t.deviceRow);
  expect(document.querySelector("[role=alert]")!.textContent).toContain(t.deviceUnreadable);
  expect([...document.querySelectorAll("button")].map((one) => one.textContent)).toEqual([expect.stringContaining(t.back)]);
});

it("drops the old rows during loading, after sign-out and on a late answer from another journal", async () => {
  local.read = async () => [copy(1)];
  await draw();
  expect(rows()).toHaveLength(1);
  let finish!: (found: unknown[]) => void;
  local.read = () => new Promise<unknown[]>((resolve) => { finish = resolve; });
  await draw();
  expect(rows()).toEqual([]);
  local.read = async () => [copy(2)];
  await draw();
  await act(async () => { finish([copy(3)]); });
  expect(rows()).toEqual([expect.stringContaining(t.deviceSmall("2026-12-02"))]);
  local.read = null;
  await draw();
  expect(document.body.textContent).toBe("");
});
