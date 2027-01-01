"use client";

// ED-POB-115: in "Izvoz rada", one Word file or PDF without the colors of the marker. Offered only when the work has
// marked text and the server has the choice, so there is never a box that does nothing.
import { useEffect, useState } from "react";

import { offersExportChoice } from "../../../../../../src/client/work-export";
import type { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useLocalDocumentId } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { oglAlatiHr } from "./messages.hr";
import styles from "./UncitedChoice.module.css";

const t = oglAlatiHr.export.colors;

type Editor = NonNullable<ReturnType<typeof useLocalEditorIfAny>>;

export function hasMarker(editor: Editor): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    found ||= node.marks.some((mark) => mark.type.name === "highlight");
    return !found;
  });
  return found;
}

export default function MarkerChoice({ editor, checked, onChange }: { editor: Editor; checked: boolean; onChange: (checked: boolean) => void }) {
  const documentId = useLocalDocumentId();
  // The work as it stands when the window opens.
  const [marked] = useState(() => hasMarker(editor));
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!marked || !documentId) return;
    let open = true;
    void offersExportChoice(documentId).then((answer) => { if (open) setOffered(answer); });
    return () => { open = false; };
  }, [marked, documentId]);
  if (!offered) return null;
  return (
    <section className={styles.uncited}>
      <ul>
        <li>
          <label>
            <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-describedby="marker-choice-note" />
            <span>{t.label}</span>
          </label>
        </li>
      </ul>
      <p className={styles.hint} id="marker-choice-note">{t.note}</p>
    </section>
  );
}
