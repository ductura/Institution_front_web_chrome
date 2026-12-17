"use client";

import { useRef, useState } from "react";
import { Dialog } from "@ductura/ui";

import styles from "../shell/ogl-dialog.module.css";
import { toolbarBehaviourHr as hr } from "./messages.hr";

/** One command of Umetni: its id, name and (if it has one) the word beside it or the reason it is off. */
export type InsertEntry = { id: string; label: string; hint?: string; disabled?: boolean };

/** The sample's filterPalette: a command stays when the words are in its name or hint. */
export function filterInsertEntries(entries: readonly InsertEntry[], query: string): InsertEntry[] {
  const q = query.trim().toLocaleLowerCase("hr");
  if (q === "") return [...entries];
  return entries.filter((e) => `${e.label} ${e.hint ?? ""}`.toLocaleLowerCase("hr").includes(q));
}

/**
 * ED-OGL-4: Umetni as the sample editor's palette dialog (tools.js palette(true)): a search field and the group
 * "Dodaj u tekst" as a grid of commands. It closes first and the chosen dialog opens after it (palette.ts later()).
 */
export function InsertPalette({ open, title, entries, onClose, onPick }: {
  open: boolean; title: string; entries: readonly InsertEntry[]; onClose: () => void; onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const shown = filterInsertEntries(entries, query);
  const close = () => { setQuery(""); onClose(); };
  const pick = (id: string) => { close(); setTimeout(() => onPick(id), 0); };
  return (
    <Dialog open={open} sheet wide title={title} onClose={close} initialFocus={search}>
      <label className={`${styles.field} ${styles.search}`}>
        <span>{hr.insertSearch}</span>
        <input ref={search} type="search" value={query} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      </label>
      {shown.length === 0 ? <div className={styles.empty}>{hr.insertNone}</div> : (
        <>
          <h3 className={styles.group}>{hr.insertGroup}</h3>
          <div className={styles.commands}>
            {shown.map((e) => (
              <button key={e.id} type="button" className={styles.entry} data-insert={e.id} disabled={e.disabled} onClick={() => pick(e.id)}>
                <span><b>{e.label}</b>{e.hint ? <small>{e.hint}</small> : null}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

