"use client";

import { useRef, useState } from "react";
import { Dialog } from "@ductura/ui";

import styles from "../shell/ogl-dialog.module.css";
import type { GlyphName } from "../shell/sample-icons";
import { Entry } from "../shell/sample-parts";
import { toolbarBehaviourHr as hr } from "./messages.hr";
import { commandNamesHr as names } from "../../../../../../src/components/editor/commands/command-names.hr";

/** One command of Umetni: its id, name and (if it has one) the word beside it or the reason it is off. */
export type InsertEntry = { id: string; label: string; hint?: string; disabled?: boolean };

/** The sample's filterPalette: a command stays when the words are in its name or hint. */
export function filterInsertEntries<T extends InsertEntry>(entries: readonly T[], query: string): T[] {
  const q = query.trim().toLocaleLowerCase("hr");
  if (q === "") return [...entries];
  return entries.filter((e) => `${e.label} ${e.hint ?? ""}`.toLocaleLowerCase("hr").includes(q));
}

/**
 * ED-OGL-4: Umetni as the sample editor's palette dialog (tools.js palette(true)): a search field and the group
 * "Dodaj u tekst" as a grid of commands. It closes first and the chosen dialog opens after it (palette.ts later()).
 */
/**
 * The sample's insertKeys order (tools.js) with each command's icon and name from its `cmds` map. Our ids that the sample
 * has no key for (Uredi tablicu is its tools.js `tables`, the rest are ours) keep their own name and go after their kin.
 */
const SAMPLE: Record<string, { icon: GlyphName; label?: string; order: number }> = {
  chapter: { icon: "Plus", label: "Novo poglavlje", order: 1 },
  cite: { icon: "AtSign", label: "Navod", order: 2 },
  newSource: { icon: "BookOpen", label: "Novi izvor", order: 3 },
  table: { icon: "Table2", label: "Tablica", order: 4 },
  editTable: { icon: "Table2", label: "Uredi tablicu", order: 4.5 },
  image: { icon: "Image", label: "Slika", order: 5 },
  footnote: { icon: "Asterisk", label: "Fusnota", order: 6 },
  xref: { icon: "Hash", label: "Unakrsna uputnica", order: 7 },
  link: { icon: "Link", label: "Poveznica", order: 8 },
  unlink: { icon: "Unlink2", label: "Ukloni poveznicu", order: 8.5 },
  formula: { icon: "Sigma", label: "Formula", order: 9 },
  inlineFormula: { icon: "Sigma", label: "Formula unutar retka", order: 10 },
  chem: { icon: "FlaskConical", label: "Kemijska formula", order: 11 },
  codeBlock: { icon: "CodeXml", order: 12 },
  hole: { icon: "SquarePen", label: names.hole, order: 13 },
  fillHole: { icon: "PencilLine", order: 13.5 },
  pageBreak: { icon: "SeparatorHorizontal", label: "Prijelom stranice", order: 15 },
  horizontalRule: { icon: "Minus", label: "Vodoravna crta", order: 15.2 },
  running: { icon: "FileText", label: "Postavke odjeljka", order: 15.5 },
  workParts: { icon: "Blocks", label: "Dijelovi rada", order: 16 },
  importFile: { icon: "FileUp", label: "Uvezi Word ili tekst", order: 20 },
  // Our paste import, with its declaration, beside the sample's file import: its own name and icon, not a second "Uvezi".
  importText: { icon: "ClipboardPenLine", label: "Zalijepi postojeći tekst", order: 20.5 },
  phrase: { icon: "BookMarked", label: "Vlastite fraze", order: 21 },
  // The sample's variant and chars keys (workspace.js, tools.js).
  variant: { icon: "CopyPlus", label: "Varijante odlomka", order: 22 },
  characters: { icon: "Omega", label: "Znakovi", order: 14 },
  // Ours, with no sample key: icons from the sample's own set, never the empty circle.
  box: { icon: "Square", order: 24 },
  language: { icon: "Globe", order: 25 },
  newSkeleton: { icon: "LayoutTemplate", order: 26 },
  skeleton: { icon: "LayoutTemplate", order: 27 },
  missingStructure: { icon: "ListPlus", order: 28 },
};

/** The sample's order and names; unknown ids keep their place after the known ones. */
export function sampleOrdered(entries: readonly InsertEntry[]): (InsertEntry & { icon: GlyphName })[] {
  return entries
    .map((e, i) => ({ e, i, s: SAMPLE[e.id] }))
    .sort((a, b) => (a.s?.order ?? 100) - (b.s?.order ?? 100) || a.i - b.i)
    .map(({ e, s }) => ({ ...e, label: s?.label ?? e.label, icon: s?.icon ?? "Circle" }));
}

export function InsertPalette({ open, title, entries, onClose, onPick }: {
  open: boolean; title: string; entries: readonly InsertEntry[]; onClose: () => void; onPick: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const shown = filterInsertEntries(sampleOrdered(entries), query);
  const close = () => { setQuery(""); onClose(); };
  const pick = (id: string) => { close(); setTimeout(() => onPick(id), 0); };
  return (
    <Dialog open={open} sheet wide title={title} onClose={close} initialFocus={search}>
      <label className={`${styles.field} ${styles.search}`}>
        <span>{hr.insertSearch}</span>
        <input ref={search} type="search" value={query} placeholder={hr.insertPlaceholder} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      </label>
      {shown.length === 0 ? <div className={styles.empty}>{hr.insertNone}</div> : (
        <>
          <h3 className={styles.group}>{hr.insertGroup}</h3>
          <div className={styles.commands}>
            {shown.map((e) => (
              <Entry key={e.id} icon={e.icon} title={e.label} small={e.disabled ? e.hint : undefined} data-insert={e.id} disabled={e.disabled} onClick={() => pick(e.id)} />
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

