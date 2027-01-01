// @vitest-environment jsdom
// ED-POB-12: the finding under the pointer offers its repair; the text changes only when it is chosen.
import { Editor } from "@tiptap/core";
import { undo } from "@tiptap/pm/history";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV5 } from "@/editor";

import { lektaEntries, runLektaEntry } from "./lekta-block";

let editor: Editor | undefined;
afterEach(() => editor?.destroy());

const make = (text: string) => (editor = new Editor({
  extensions: createEditorExtensionsV5(),
  content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "11111111-1111-4111-8111-111111111111" }, content: [{ type: "text", text }] }] },
}));

describe("lekta block", () => {
  it("offers the repair on the finding only, shows before and after, and one undo takes it back", () => {
    const e = make("Ovo je  tekst bez drugih sitnica.");
    expect(lektaEntries(e, 25)).toEqual([]);
    const [heading, item] = lektaEntries(e, 8);
    expect(heading).toEqual({ kind: "heading", label: "Lekta" });
    expect(item).toMatchObject({ kind: "item", label: "Popravi: Dvostruki razmak", hint: "Ovo je␣␣tekst bez drugi… → Ovo je tekst bez drugi…", stacked: true });
    expect(e.state.doc.textContent).toBe("Ovo je  tekst bez drugih sitnica.");
    expect(item?.kind === "item" && runLektaEntry(e, item.id, 8)).toBe(true);
    expect(e.state.doc.textContent).toBe("Ovo je tekst bez drugih sitnica.");
    undo(e.state, e.view.dispatch);
    expect(e.state.doc.textContent).toBe("Ovo je  tekst bez drugih sitnica.");
  });

  it("changes nothing and says why when no point before the repair can be kept (R-139)", async () => {
    const e = make("Ovo je  tekst bez drugih sitnica.");
    const item = lektaEntries(e, 8)[1]!;
    const commit = vi.fn(async () => ({ applied: false, message: "Nema točke." }));
    const done = vi.fn();
    expect(item.kind === "item" && runLektaEntry(e, item.id, 8, commit, done)).toBe(true);
    await Promise.resolve();
    expect(e.state.doc.textContent).toBe("Ovo je  tekst bez drugih sitnica.");
    expect(done).toHaveBeenCalledExactlyOnceWith({ applied: false, message: "Nema točke." });
  });

  it("leaves other menu entries to their owner", () => {
    expect(runLektaEntry(make("Tekst."), "copy", 2)).toBe(false);
  });
});
