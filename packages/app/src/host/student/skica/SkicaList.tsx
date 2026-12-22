"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { skicaText as t } from "./messages.hr";
import styles from "./Skica.module.css";
import type { SkicaMeta, SkicaStore } from "./store.ts";

export const skicaHref = (base: string, id: string): string => appHref(base, `/student/skica/${encodeURIComponent(id)}`);
/** Opening this address starts a new skica ("Novi rad" of the works window links here). */
export const NEW_SKICA = "nova";

/** "Novi rad" and the list of the skice kept on this device (rows, not cards). Nothing here reaches a server. */
export function SkicaList({ store, base, now = Date.now, stamp = DEFAULT_STAMP, onOpen }: {
  store: SkicaStore;
  base: string;
  now?: () => number;
  /** How times are written: the person's region; Zagreb without one. */
  stamp?: Stamp;
  /** Where a new skica goes; the page navigates, tests record. */
  onOpen: (href: string) => void;
}) {
  const [items, setItems] = useState<SkicaMeta[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [asked, setAsked] = useState<SkicaMeta | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const creating = useRef(false);
  const name = (m: SkicaMeta) => (m.title.trim() === "" ? t.untitled : m.title);

  const load = useCallback(() => store.list().then(setItems, () => setProblem(t.unavailable)), [store]);
  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (creating.current) return;
    creating.current = true;
    setProblem(null);
    const made = await store.create(now());
    creating.current = false;
    if (made.kind === "created") onOpen(skicaHref(base, made.id));
    else setProblem(t.createFailed);
  };
  const confirm = async () => {
    const target = asked;
    setAsked(null);
    setProblem(null);
    if (!target) return;
    try { await store.remove(target.id); } catch { setProblem(t.removeFailed); return; }
    await load();
  };

  return (
    <section className={styles.list} aria-labelledby="skica-heading" data-skica-list="">
      <div className={styles.head}>
        <h2 id="skica-heading">{t.heading}</h2>
        <Button tone="secondary" onClick={() => void create()}>{t.newWork}</Button>
      </div>
      {problem && <p className={styles.problem} role="alert">{problem}</p>}
      {items?.length === 0 && <p className={styles.note}>{t.empty}</p>}
      {items !== null && items.length > 0 && (
        <ul className={styles.rows}>
          {items.map((m) => (
            <li key={m.id} data-skica-id={m.id}>
              <a href={skicaHref(base, m.id)} aria-label={t.openName(name(m))}>{name(m)}</a>
              <span className={styles.note}>{t.edited(stamp.dateTime(m.updatedAt))}</span>
              <Button tone="quiet" size="dense" aria-label={t.removeName(name(m))} onClick={() => setAsked(m)}>{t.remove}</Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={asked !== null}
        title={t.confirmTitle}
        onClose={() => setAsked(null)}
        initialFocus={cancelRef}
        actions={(
          <>
            <Button ref={cancelRef} tone="secondary" onClick={() => setAsked(null)}>{t.cancel}</Button>
            <Button tone="danger" onClick={() => void confirm()}>{t.confirmYes}</Button>
          </>
        )}
      >
        <p>{t.confirmBody}</p>
      </Dialog>
    </section>
  );
}
