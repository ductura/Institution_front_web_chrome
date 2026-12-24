import { EditorContent, useEditor } from "@tiptap/react";
import { createRoot } from "react-dom/client";
import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import type { Transaction } from "@tiptap/pm/state";
import { createEditorExtensions, SourceObserver, sourceOfChange, tiptapToCanonical } from "@/editor";
import { CompositionWatch } from "../composition-watch";
import { KeyPaceWatch } from "../key-pace-watch";
import { canonicalTextBlocks, OriginTracker, originOfChange } from "../origin-tracker";

/**
 * WEB-PODRIJETLO-UNOSA: the sheet's origin path as `LocalDocument` wires it (source observer, composition watch,
 * key pace watch, evidence source, origin tracker), so the spec can drive it with real Chromium input. Invented text only.
 */
function Fixture() {
  const [observer] = useState(() => new SourceObserver());
  const [composition] = useState(() => new CompositionWatch());
  const [pace] = useState(() => new KeyPaceWatch());
  const [tracker] = useState(() => new OriginTracker());
  const editor = useEditor({
    extensions: [...createEditorExtensions(""), observer.extension, composition.extension, pace.extension],
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Tekst rada" } },
    onTransaction: ({ editor, transaction, appendedTransactions }: { editor: Editor; transaction: Transaction; appendedTransactions: Transaction[] }) => {
      const all = [transaction, ...appendedTransactions];
      const seen = observer.take(all);
      if (!all.some((tr) => tr.docChanged)) return;
      tracker.apply(all, originOfChange(all, sourceOfChange(all, seen), composition.composed(seen), pace.impossible), undoDepth(editor.state));
    },
  });
  const hooks = window as unknown as Record<string, unknown>;
  /** The sheet's text and the kind of each run of it, as the next confirmed revision would send them. */
  hooks.__origin = () => {
    const doc = editor!.state.doc;
    const canonical = tiptapToCanonical(doc.toJSON() as Parameters<typeof tiptapToCanonical>[0]);
    if (!canonical.ok) return { text: doc.textContent, runs: [] };
    const chars = Array.from(doc.textContent);
    const runs = tracker.segmentsFor(canonicalTextBlocks(canonical.doc)).map((s) => [chars.slice(s.start, s.end).join(""), s.kind]);
    return { text: doc.textContent, runs };
  };
  /** A page script: an untrusted composition event, then text put in by a command. */
  hooks.__programInsert = (text: string) => {
    editor!.view.dom.dispatchEvent(new CompositionEvent("compositionstart", { data: "" }));
    editor!.commands.insertContent(text);
  };
  return <main><h1>Ogledni rad</h1><EditorContent editor={editor} /></main>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
