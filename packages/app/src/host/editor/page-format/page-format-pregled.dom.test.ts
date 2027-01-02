// @vitest-environment jsdom
// ED-DIJALOG-OBLIK (nastavak WEB #2176): the row "Oblik stranice" on the first screen of Pregled asks for the
// toolbar's page format dialog. It opens the profile's read-only dialog, the focus goes back to the row on closing
// and the work's text stays as it was. Invented profiles and text only.
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/editor/LocalDocument", () => ({
  useLocalEditor: () => null,
  useLocalEditorIfAny: () => null,
  useLocalIsolatedEditIfAny: () => null,
}));

import { pagesMessages as t } from "@/components/editor/pages/messages.hr";
import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { PregledGroup } from "../right/PregledGroup";
import { profileById } from "../../../../test-fakes/example-profiles";
import { StudentToolbar } from "../toolbar/StudentToolbar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("Oblik stranice from Pregled", () => {
  let root: Root | undefined;
  let editor: Editor | undefined;
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  });
  afterEach(() => {
    act(() => root?.unmount());
    editor?.destroy();
    root = undefined;
    editor = undefined;
    document.body.innerHTML = "";
  });

  const mount = async () => {
    editor = new Editor({
      extensions: createEditorExtensionsV3(),
      // Fixed block ids: the editor gives ids to blocks without one at its first transaction, which is not a change of the text.
      content: { type: "doc", content: [
        { type: "heading", attrs: { level: 1, nodeId: "00000000-0000-4000-8000-000000000001" }, content: [{ type: "text", text: "Uvod" }] },
        { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000002" }, content: [{ type: "text", text: "Prva rečenica oglednog rada." }] },
        { type: "heading", attrs: { level: 1, nodeId: "00000000-0000-4000-8000-000000000003" }, content: [{ type: "text", text: "Zaključak" }] },
        { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000004" }, content: [{ type: "text", text: "Zadnja rečenica." }] },
      ] },
    });
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => {
      root?.render(h("div", null,
        h(StudentToolbar, { workPartsKey: "k", skeletonProfile: profileById("df-diplomski") }),
        h(PregledGroup, { editor, documentId: "rad-1" })));
    });
    const row = document.querySelector<HTMLButtonElement>('[data-pregled] button[data-provjera-row="oblik-stranice"]');
    if (!row) throw new Error("missing row Oblik stranice");
    return row;
  };

  it("opens the profile's read-only dialog, returns the focus to the row and leaves the text unchanged", async () => {
    const row = await mount();
    const before = JSON.stringify(editor!.getJSON());
    expect(document.querySelector("dialog[open]")).toBeNull();

    row.focus();
    await act(async () => { row.click(); });
    const dialog = document.querySelector("dialog[open]");
    expect(dialog?.textContent).toContain(t.formatTitle);
    expect(dialog?.textContent).toContain("Fakultet društvenih znanosti Primjer – diplomski rad");
    expect(dialog?.textContent).toContain(t.fromRules);
    // Read only: nothing to type into, only the close button.
    expect(dialog?.querySelectorAll("input, textarea, select")).toHaveLength(0);
    expect(dialog?.contains(document.activeElement)).toBe(true);
    // Initial focus belongs above the ruler even on a short phone screen.
    expect(document.activeElement).toBe(dialog?.querySelector("p"));
    expect(document.activeElement?.getAttribute("tabindex")).toBe("-1");

    const close = [...(dialog?.querySelectorAll("button") ?? [])].find((b) => b.getAttribute("aria-label") === t.close);
    if (!close) throw new Error("missing Zatvori");
    await act(async () => { close.click(); });
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement).toBe(row);
    expect(JSON.stringify(editor!.getJSON())).toBe(before);
  });
});
