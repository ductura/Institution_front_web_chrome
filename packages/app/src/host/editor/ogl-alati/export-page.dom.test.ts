// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { offerDialog, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { ExportDialog } from "./ExportDialog";
import { oglAlatiHr } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); });

const show = () => {
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root!.render(createElement(ExportDialog, { title: "Rad" })));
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

// NF-S-EVID-IZVOZ-WEB: once "Izvezi" is folded off the bar, this window is the only way to the evidence.
describe("the export window's row for the student's evidence", () => {
  it("closes the export and asks for the evidence window", () => {
    const asked: string[] = [];
    const heard = (e: Event) => { asked.push((e as CustomEvent<string>).detail); };
    const withdraw = offerDialog("evidence");
    try {
      show();
      document.addEventListener("ductura:editor-dialog", heard);
      act(() => row(oglAlatiHr.export.evidence.title)!.click());
      expect(asked).toEqual(["evidence"]);
      expect(document.querySelector("dialog")).toBeNull();
    } finally {
      act(() => withdraw());
      document.removeEventListener("ductura:editor-dialog", heard);
    }
  });

  it("is absent until the work's document is known", () => {
    show();
    expect(row(oglAlatiHr.export.evidence.title)).toBeUndefined();
  });
});
