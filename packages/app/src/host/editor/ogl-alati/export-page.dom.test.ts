// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { offerDialog, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4";
import { ExportDialog } from "./ExportDialog";
import { oglAlatiHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

const session = vi.hoisted(() => ({ editor: null as Editor | null, signedOut: false, download: vi.fn() }));
vi.mock("@/components/editor/LocalDocument", async original => ({
  ...await original<typeof import("@/components/editor/LocalDocument")>(),
  useLocalEditorIfAny: () => session.editor,
  useLocalSignedOutIfAny: () => session.signedOut,
}));
vi.mock("@/components/editor/EarlierDraft", () => ({ downloadBlob: session.download }));

vi.mock("../citation-styles/use-institution-style", () => ({ useInstitutionStyle: () => ({ kind: "loading" }) }));

const show = (saved = true, assignmentId?: string) => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(createElement(ExportDialog, { title: "Rad", saved, assignmentId })));
  act(() => { requestDialog("export"); });
};
const row = (title: string = oglAlatiHr.export.page.title) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(title));

describe("the export window's row for the page format", () => {
  it("closes the export and asks for the page format window", () => {
    const asked: unknown[] = [];
    const heard = (e: Event) => { if ((e as CustomEvent).detail === "pageFormat") asked.push("pageFormat"); };
    document.addEventListener("ductura:editor-dialog", heard);
    const withdraw = offerDialog("pageFormat");
    try {
      show();
      act(() => row()!.click());
      expect(asked).toEqual(["pageFormat"]);
      expect(document.querySelector("dialog")).toBeNull();
    } finally {
      act(() => withdraw());
      document.removeEventListener("ductura:editor-dialog", heard);
    }
  });

  it("is absent where no page format window is mounted", () => {
    show();
    expect(document.querySelector("dialog")).not.toBeNull();
    expect(row()).toBeUndefined();
  });
});

// NF-S-EVID-IZVOZ-WEB, WEB-V21-STEM-LATEX-IZVOZ: once "Izvezi" is folded off the bar, this window is the only way to them.
describe.each(["evidence", "latex"] as const)("the export window's %s row", (name) => {
  it("closes the export and asks for it", () => {
    const asked: string[] = [];
    const heard = (e: Event) => { asked.push((e as CustomEvent<string>).detail); };
    const withdraw = offerDialog(name);
    try {
      show();
      document.addEventListener("ductura:editor-dialog", heard);
      act(() => row(oglAlatiHr.export[name].title)!.click());
      expect(asked).toEqual([name]);
      expect(document.querySelector("dialog")).toBeNull();
    } finally {
      act(() => withdraw());
      document.removeEventListener("ductura:editor-dialog", heard);
    }
  });

  it("is absent while no host can do it", () => {
    show();
    expect(row(oglAlatiHr.export[name].title)).toBeUndefined();
  });
});

describe("TEI download", () => {
  afterEach(() => {
    session.editor?.destroy();
    session.editor = null;
    session.signedOut = false;
    session.download.mockClear();
    vi.unstubAllGlobals();
  });
  const tei = () => row(oglAlatiHr.export.tei.title);
  it.each([4, 5])("exports the live v%i manuscript without editing it", (version) => {
    // vmForks borrows Node structuredClone, whose output belongs to a different realm.
    vi.stubGlobal("structuredClone", (value: unknown) => value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
    const editor = new Editor({
      enableCoreExtensions: V4_CORE_EXTENSIONS,
      extensions: version === 4 ? createEditorExtensionsV4() : createEditorExtensionsV5(),
      content: canonicalToTiptapV4({ ...FIXTURE_V4, schemaVersion: version as 4 | 5 }),
    });
    session.editor = editor;
    const before = editor.getJSON();
    show(version === 5, version === 5 ? "assignment" : undefined);
    act(() => tei()!.click());
    expect(session.download).toHaveBeenCalledWith(expect.any(Blob), "Rad.tei.xml");
    expect(editor.getJSON()).toEqual(before);
  });

  it("never offers TEI without an open sheet or after sign-out", () => {
    show(false);
    expect(tei()).toBeUndefined();
    session.editor = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS });
    act(() => root!.render(createElement(ExportDialog, { title: "Rad", saved: true })));
    expect(tei()).toBeUndefined();
    session.signedOut = true;
    act(() => root!.render(createElement(ExportDialog, { title: "Rad", saved: false })));
    expect(tei()).toBeUndefined();
    expect(session.download).not.toHaveBeenCalled();
  });
});
