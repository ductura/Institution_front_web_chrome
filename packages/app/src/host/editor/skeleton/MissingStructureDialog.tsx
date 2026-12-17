"use client";

// ED-OGL-4 "Dopuni strukturu": the headings of the skeleton a work already under way lacks; the student picks which.
import { Dialog } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useState } from "react";

import styles from "../shell/ogl-dialog.module.css";
import { Icon } from "../shell/sample-icons";
import { Foot, Note } from "../shell/sample-parts";
import type { RuleProfile } from "../rules/profiles";
import { newWorkSkeletonMessages as t } from "./messages.hr";
import { addMissingStructure, missingSections } from "./new-work-skeleton";

export const missingStructureHr = {
  menu: "Dopuni strukturu rada…",
  title: "Struktura rada",
  intro: "Umeću se samo naslovi koje rad još nema, s uputom u uglatim zagradama. Vaš tekst se ne dira.",
  none: "Rad već ima sve naslove kostura.",
  save: "Dodaj odabrano",
  done: (n: number) => `Dodano naslova: ${n}.`,
} as const;

export function MissingStructureDialog({ editor, profile, onClose, onDone }: { editor: Editor; profile: RuleProfile | null; onClose: () => void; onDone?: (added: number) => void }) {
  const missing = missingSections(editor.state.doc, profile);
  const [picked, setPicked] = useState<string[]>(() => missing.map((m) => m.key));
  const [error, setError] = useState<string>();
  const confirm = () => {
    const added = addMissingStructure(editor, profile, picked);
    if (added === null) { setError(t.applyError); return; }
    onDone?.(added);
    onClose();
  };
  return (
    <Dialog open sheet title={missingStructureHr.title} error={error} onClose={onClose}>
      {missing.map((m) => (
        <label key={m.key} className={styles.structRow}>
          <input type="checkbox" checked={picked.includes(m.key)}
            onChange={(event) => setPicked((now) => event.target.checked ? [...now, m.key] : now.filter((k) => k !== m.key))} />
          <span>{m.title}</span><Icon name="Check" size={16} />
        </label>
      ))}
      <Note>{missing.length === 0 ? missingStructureHr.none : missingStructureHr.intro}</Note>
      <Foot cancel={t.cancel} onCancel={onClose} label={missingStructureHr.save} icon="Plus" onPrimary={confirm} disabled={picked.length === 0} />
    </Dialog>
  );
}
