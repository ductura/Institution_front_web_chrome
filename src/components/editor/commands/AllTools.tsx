"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Dialog, type Command } from "@ductura/ui";

import { editorCommandsHr as t } from "./messages.hr";
import { pushRecent, readRecent, saveRecent, stepTool, toolSections } from "./all-tools-logic";
import styles from "./AllTools.module.css";

type Props = {
  open: boolean;
  commands: readonly Command[];
  /** Runs the chosen command; the dialog closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

/**
 * ED-OGL-3 §2.1: the sample's "Svi alati" (tools.js palette). Replaces the shared CommandPalette in the student editor:
 * a search field (diacritics ignored), every command under its group in the sample's order, the recent ones first.
 * Combobox over a listbox with aria-activedescendant; the Dialog traps focus and returns it to the trigger.
 */
export function AllToolsDialog({ open, commands, onRun, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setChosen(null);
    setRecent(readRecent());
  }, [open]);

  const sections = useMemo(() => toolSections(commands, query, recent, t.allTools.recent), [commands, query, recent]);
  const flat = useMemo(() => sections.flatMap((section) => section.items), [sections]);
  const found = flat.findIndex((command) => command.id === chosen && !command.disabled);
  const active = found >= 0 ? found : flat.findIndex((command) => !command.disabled);

  useEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId]);

  const run = (command: Command | undefined) => {
    if (!command || command.disabled) return;
    saveRecent(pushRecent(recent, command.id));
    onClose();
    onRun(command.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      // A search input would clear its text first; Escape closes the dialog.
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = stepTool(flat, active, event.key === "ArrowDown" ? 1 : -1);
      setChosen(flat[next]?.id ?? null);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(flat[active]);
    }
  };

  return (
    <Dialog open={open} sheet wide title={t.allTools.title} closeLabel={t.allTools.close} onClose={onClose} initialFocus={field}>
      <label className={styles.field}>
        <span className={styles.label}>{t.allTools.search}</span>
        <input ref={field} className={styles.input} type="search" role="combobox" aria-expanded="true" aria-controls={listId}
          aria-autocomplete="list" aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          placeholder={t.allTools.placeholder} autoComplete="off" value={query}
          onChange={(event) => { setChosen(null); setQuery(event.target.value); }} onKeyDown={onKeyDown} />
      </label>
      <div id={listId} role="listbox" aria-label={t.allTools.title}>
        {sections.map((section) => (
          <section key={section.title} className={styles.section} role="group" aria-label={section.title}>
            <h3 aria-hidden="true">{section.title}</h3>
            <div className={styles.commands}>
              {section.items.map((command) => {
                const index = flat.indexOf(command);
                const classes = [styles.entry, index === active ? styles.on : "", command.disabled ? styles.off : ""].filter(Boolean).join(" ");
                return (
                  <div key={command.id} id={`${listId}-${index}`} role="option" className={classes}
                    aria-selected={index === active} aria-disabled={command.disabled || undefined}
                    onMouseMove={() => { if (!command.disabled) setChosen(command.id); }} onClick={() => run(command)}>
                    <span><b>{command.label}</b>{command.hint ? <small>{command.hint}</small> : null}</span>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {flat.length === 0 ? <p className={styles.empty} role="status">{t.allTools.empty}</p> : null}
    </Dialog>
  );
}
