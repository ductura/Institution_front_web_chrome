"use client";

import { Button, Details, Select } from "@ductura/ui";
import type { NotebookEntry } from "./notebook";
import { backLinks, noteKey, type NoteLinks } from "./links";
import { sourceNotebookHr as t } from "./messages.hr";
import styles from "./SourceNotebook.module.css";

/** A note as a short name: its source, page and first words. */
function noteName(entry: NotebookEntry) {
  const words = (entry.note || entry.quote || "").replace(/\s+/gu, " ").trim();
  const short = words.length > 40 ? `${words.slice(0, 40).trimEnd()}…` : words;
  return [entry.source.label, entry.page && t.page(entry.page), short].filter(Boolean).join(", ");
}

export function NoteLinksRow({ entry, entries, links, onChange, onOpen }: {
  entry: NotebookEntry; entries: readonly NotebookEntry[]; links: NoteLinks;
  onChange: (from: string, to: string, on: boolean) => void; onOpen: (key: string) => void;
}) {
  const key = noteKey(entry);
  const byKey = new Map(entries.map((e) => [noteKey(e), e]));
  // A link to a deleted note, or one that could not be read now, is kept but not shown.
  const found = (keys: readonly string[]) => keys.flatMap((k) => { const e = byKey.get(k); return e ? [[k, e] as const] : []; });
  const out = found(links.get(key) ?? []);
  const back = found(backLinks(links, key));
  const free = entries.filter((e) => noteKey(e) !== key && !out.some(([k]) => k === noteKey(e)));
  if (entries.length < 2) return null;

  const jump = ([k, e]: readonly [string, NotebookEntry]) =>
    <button type="button" className={styles.linkName} onClick={() => onOpen(k)}>{noteName(e)}</button>;
  return <Details summary={t.links(out.length + back.length)}>
    <div className={styles.links}>
      {out.length > 0 && <ul aria-label={t.linksOut} className={styles.linkList}>
        {out.map((row) => <li key={row[0]}>{jump(row)}
          <Button tone="quiet" aria-label={`${t.unlink}: ${noteName(row[1])}`} onClick={() => onChange(key, row[0], false)}>{t.unlink}</Button></li>)}
      </ul>}
      {back.length > 0 && <>
        <small>{t.linksBack}</small>
        <ul aria-label={t.linksBack} className={styles.linkList}>{back.map((row) => <li key={row[0]}>{jump(row)}</li>)}</ul>
      </>}
      {free.length > 0 && <Select label={t.linkAdd} placeholder={t.linkPlaceholder} value=""
        options={free.map((e) => ({ value: noteKey(e), label: noteName(e) }))}
        onChange={(event) => { if (event.currentTarget.value) onChange(key, event.currentTarget.value, true); }} />}
      <small>{t.linksDevice}</small>
    </div>
  </Details>;
}
