"use client";

// IDE-S8: the student's own list in the window that sends a revision to the mentor. It loads when that window opens.
import { Button, Checkbox, TextField } from "@ductura/ui";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { deviceOwner } from "../../../../../../../src/client/device-forget";
import { pagePerson, subscribePagePerson } from "../../../../../../../src/client/page-person";
import { addItem, changeItems, MAX_ITEM_LENGTH, MAX_ITEMS, readItems, type Item } from "./send-checklist";
import { sendChecklistHr as t } from "./send-checklist.hr";
import styles from "./SendChecklist.module.css";

function currentOwner(): string | null {
  const scope = pagePerson();
  return scope && deviceOwner() === scope ? scope : null;
}

export default function SendChecklist() {
  const owner = useSyncExternalStore(subscribePagePerson, currentOwner, () => null);
  // Keyed by the person, so another account never sees the list that was read for this one.
  return owner ? <List key={owner} owner={owner} /> : null;
}

function load(owner: string): Item[] | null {
  try { return readItems(window.localStorage, owner); } catch { return null; }
}

function List({ owner }: { owner: string }) {
  const [items, setItems] = useState(() => load(owner));
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [draft, setDraft] = useState("");
  const [failed, setFailed] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  function change(apply: (items: Item[]) => Item[]): boolean {
    if (currentOwner() !== owner) return false;
    try {
      setItems(changeItems(window.localStorage, owner, apply));
      setFailed(false);
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim() !== "" && change((rows) => addItem(rows, draft, crypto.randomUUID()))) setDraft("");
    input.current?.focus();
  };
  const tick = (id: string, on: boolean) => setTicked((before) => {
    const next = new Set(before);
    if (on) next.add(id); else next.delete(id);
    return next;
  });
  const full = (items?.length ?? 0) >= MAX_ITEMS;

  return (
    <section className={styles.list} aria-label={t.title} data-send-checklist="">
      <h3 className={styles.head}>{t.title}</h3>
      <p className={styles.note}>{t.note}</p>
      {items === null || failed ? <p className={styles.note} role="alert">{t.failed}</p> : null}
      {items === null ? null : (
        <>
          {items.length === 0 ? <p className={styles.note}>{t.empty}</p> : (
            <ul className={styles.rows}>
              {items.map((item) => (
                <li key={item.id} className={styles.row}>
                  <Checkbox label={item.text} checked={ticked.has(item.id)} onChange={(event) => tick(item.id, event.target.checked)} />
                  <Button tone="quiet" aria-label={t.removeLabel(item.text)}
                    onClick={() => { change((rows) => rows.filter((row) => row.id !== item.id)); input.current?.focus(); }}>{t.remove}</Button>
                </li>
              ))}
            </ul>
          )}
          <form className={styles.add} onSubmit={submit}>
            <TextField ref={input} label={t.input} value={draft} maxLength={MAX_ITEM_LENGTH} autoComplete="off"
              onChange={(event) => setDraft(event.target.value)} />
            <Button tone="quiet" type="submit" disabled={full || draft.trim() === ""}>{t.add}</Button>
          </form>
          {full ? <p className={styles.note}>{t.full}</p> : null}
        </>
      )}
    </section>
  );
}
