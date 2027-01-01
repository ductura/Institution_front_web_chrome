"use client";

// ED-POB-156: the reporting checklist beside the text. The student links an item to the paragraph that holds the
// caret, and a linked item jumps back to it. Nothing is written into the work and nothing is judged.
import { useState } from "react";

import type { Editor } from "@tiptap/core";

import { jumpToBlock } from "../../right/jump";
import { useDeviceValue, useEditorRead } from "../use-left";
import { LIST_KEYS, LISTS, type ListKey } from "./lists";
import { checklistsHr as t } from "./messages.hr";
import { EMPTY_CHECKLIST, itemKey, parseChecklist, readPlaces, unlinkedCount } from "./model";
import styles from "./Checklists.module.css";

const NO_PLACES: ReturnType<typeof readPlaces> = { byId: new Map(), here: null };

export default function Checklists({ editor, workId }: { editor: Editor; workId: string }) {
  const { byId, here } = useEditorRead(editor, (i) => readPlaces(i.state.doc, i.state.selection.from), NO_PLACES);
  const [value, setValue] = useDeviceValue("checklist", workId, parseChecklist, EMPTY_CHECKLIST);
  const [failed, setFailed] = useState(false);
  const { items, forWhat } = LISTS[value.list];
  const save = (key: string, block: string | null) => {
    const links = { ...value.links };
    if (block) links[key] = block; else delete links[key];
    setFailed(!setValue({ ...value, links }));
  };

  return <div className={styles.panel} data-checklists="">
    <label className={styles.pick}>{t.list}
      <select value={value.list} onChange={(e) => setFailed(!setValue({ ...value, list: e.currentTarget.value as ListKey }))}>
        {LIST_KEYS.map((k) => <option key={k} value={k}>{LISTS[k].name}, {LISTS[k].forWhat}</option>)}
      </select>
    </label>
    <p className={styles.note}>{forWhat[0]!.toUpperCase() + forWhat.slice(1)}. {t.hint}</p>
    <p className={styles.note}>{here?.label ? t.here(here.label) : t.nowhere}</p>
    <p className={styles.count} role="status">{t.unlinked(unlinkedCount(value, byId), items.length)}</p>
    {failed && <p role="alert" className={styles.note}>{t.notSaved}</p>}
    <ol className={styles.items}>
      {items.map((item, i) => {
        const key = itemKey(value.list, i);
        const block = value.links[key];
        const place = block ? byId.get(block) : undefined;
        return <li key={key}>
          <span>{item}</span>
          {place ? <button type="button" data-bare="" className={styles.go} aria-label={t.go(item, place.label)} onClick={() => jumpToBlock(editor, place.pos)}>{place.label}</button>
            : block ? <small className={styles.note}>{t.lost}</small> : null}
          <span className={styles.actions}>
            {!place && <button type="button" data-bare="" aria-label={t.linkLabel(item)} disabled={!here?.label} onClick={() => save(key, here!.block)}>{t.link}</button>}
            {block && <button type="button" data-bare="" aria-label={t.unlinkLabel(item)} onClick={() => save(key, null)}>{t.unlink}</button>}
          </span>
        </li>;
      })}
    </ol>
  </div>;
}
