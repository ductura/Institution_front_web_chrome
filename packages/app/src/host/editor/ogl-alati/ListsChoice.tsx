"use client";

// ED-POB-129: in "Izvoz rada", the Word file with the lists of tables, figures, listings and formulas, the same the
// sheet shows. Offered only when the work has something to list and the server prints lists.
import { useEffect, useState } from "react";

import { offersExportLists } from "../../../../../../src/client/work-export";
import type { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useLocalDocumentId } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { oglAlatiHr } from "./messages.hr";
import styles from "./UncitedChoice.module.css";

const t = oglAlatiHr.export.lists;
const LISTED = new Set(["table", "image", "codeBlock", "formula"]);

type Editor = NonNullable<ReturnType<typeof useLocalEditorIfAny>>;

export function hasListed(editor: Editor): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    found ||= LISTED.has(node.type.name);
    return !found;
  });
  return found;
}

// ED-POB-131: the index of terms is in the Word file only, so the window says it where a PDF is also on offer.
export function hasIndexTerm(editor: Editor): boolean {
  let found = false;
  editor.state.doc.descendants((node) => {
    found ||= !!node.marks?.some((mark) => mark.type.name === "indexTerm");
    return !found;
  });
  return found;
}

export default function ListsChoice({ editor, checked, disabled, onChange }: { editor: Editor; checked: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
  const documentId = useLocalDocumentId();
  // The work as it stands when the window opens.
  const [listed] = useState(() => hasListed(editor));
  const [indexed] = useState(() => hasIndexTerm(editor));
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!listed || !documentId) return;
    let open = true;
    void offersExportLists(documentId).then((answer) => { if (open) setOffered(answer); });
    return () => { open = false; };
  }, [listed, documentId]);
  const note = indexed ? <p className={styles.hint}>{oglAlatiHr.export.indexWordOnly}</p> : null;
  if (!offered) return note;
  return (
    <>
      <section className={styles.uncited}>
        <ul>
          <li>
            <label>
              <input type="checkbox" checked={checked && !disabled} disabled={disabled} onChange={(event) => onChange(event.target.checked)} aria-describedby="lists-choice-note" />
              <span>{t.label}</span>
            </label>
          </li>
        </ul>
        <p className={styles.hint} id="lists-choice-note">{disabled ? t.notPlain : t.note}</p>
      </section>
      {note}
    </>
  );
}
