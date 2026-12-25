"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Dialog, type Command } from "@ductura/ui";

import { editorCommandsHr as t } from "./messages.hr";
import { firstTool, pushRecent, readRecent, saveRecent, stepTool, toolSections, type ToolCommand } from "./all-tools-logic";
import { CHEVRON_GLYPH, commandGlyph } from "./command-glyphs";
import { currentShortcutSettings } from "./shortcut-settings";
import { onMac } from "./shortcuts";
import { toolLine } from "./tool-line";
import { withToolNames } from "./tool-names";
import styles from "./AllTools.module.css";

type Props = {
  open: boolean;
  commands: readonly ToolCommand[];
  /** Runs the chosen command; the dialog closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

/** The sample's icon: `<svg class="icon" width=18 viewBox="0 0 24 24" stroke-width=1.75>`, decorative. */
function GlyphSvg({ markup, size = 18 }: { markup: string; size?: number }) {
  return (
    <svg className={styles.icon} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: markup }} />
  );
}

/** The sample's phone breakpoint (mobile.css `@media(max-width:760px)`), where #modal becomes a bottom sheet. */
export const NARROW_QUERY = "(max-width: 760px)";
function useNarrow(open: boolean): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (!open || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(NARROW_QUERY);
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [open]);
  return narrow;
}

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

  const narrow = useNarrow(open);
  // The sample's own names where the command is the sample's; ours keep their label (tool-names.ts).
  const named = useMemo(() => {
    const now = currentShortcutSettings();
    return withToolNames(commands).map((command) => (command.disabled ? command : { ...command, keys: toolLine(command, now, onMac()).line }));
  }, [commands]);
  const sections = useMemo(() => toolSections(named, query, recent, t.allTools.recent), [named, query, recent]);
  const settings = currentShortcutSettings();
  const flat = useMemo(() => sections.flatMap((section) => section.items), [sections]);
  const found = flat.findIndex((command) => command.id === chosen && !command.disabled);
  const first = firstTool(flat, query);
  // The sample opens with nothing highlighted (hover and arrow keys only); a typed query marks its first match, which Enter runs.
  const active = found >= 0 ? found : query.trim() !== "" ? first : -1;

  useEffect(() => {
    if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView?.({ block: "nearest" });
  }, [active, listId]);

  const run = (command: Command | undefined) => {
    if (!command || command.disabled) return;
    setQuery("");
    setChosen(null);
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
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next = stepTool(flat, active >= 0 ? active : step === 1 ? -1 : 0, step);
      setChosen(flat[next]?.id ?? null);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(flat[active >= 0 ? active : first]);
    }
  };

  return (
    <Dialog open={open} sheet wide title={t.allTools.title} closeLabel={t.allTools.close} onClose={onClose} initialFocus={narrow ? undefined : field}>
      <div className={narrow ? `${styles.root} ${styles.sheet}` : styles.root} data-narrow={narrow || undefined} />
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
                const { line, about } = toolLine(command, settings, onMac());
                const described = [line && `${listId}-${index}-l`, about && `${listId}-${index}-d`].filter(Boolean).join(" ");
                return (
                  <div key={command.id} id={`${listId}-${index}`} role="option" className={classes}
                    aria-selected={index === active} aria-disabled={command.disabled || undefined}
                    aria-describedby={described || undefined} title={about}
                    onClick={() => run(command)}>
                    <GlyphSvg markup={commandGlyph(command.id)} />
                    <span><b>{command.label}</b>{line ? <small id={`${listId}-${index}-l`} aria-hidden="true">{line}</small> : null}</span>
                    {about ? <span id={`${listId}-${index}-d`} hidden>{about}</span> : null}
                    <GlyphSvg markup={CHEVRON_GLYPH} size={15} />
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
