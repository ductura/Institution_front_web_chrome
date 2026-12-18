"use client";

import { useRef, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { skicaText as t } from "./messages.hr";
import type { SkicaMeta, SkicaStore } from "./store.ts";

export const skicaHref = (base: string, id: string): string => appHref(base, `/student/skica/${id}`);

const when = (at: number): string => new Date(at).toLocaleString("hr-HR", { dateStyle: "medium", timeStyle: "short" });

/** "Novi rad" and the list of the skice kept on this device (rows, not cards). Nothing here reaches a server. */
export function SkicaList({ store, base, now = Date.now, onOpen }: {
  store: SkicaStore;
  base: string;
  now?: () => number;
  /** Where a new or opened skica goes; the page navigates, tests record. */
  onOpen: (href: string) => void;
}) {
  const [items, setItems] = useState<SkicaMeta[]>(() => store.list());
  const [asked, setAsked] = useState<SkicaMeta | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const name = (m: SkicaMeta) => (m.title.trim() === "" ? t.untitled : m.title);

  const create = () => onOpen(skicaHref(base, store.create(now()).id));
  const confirm = () => {
    if (asked) store.remove(asked.id);
    setAsked(null);
    setItems(store.list());
  };

  return (
    <section aria-labelledby="skica-heading" data-skica-list="">
      <div>
        <h2 id="skica-heading">{t.heading}</h2>
        <Button tone="secondary" onClick={create}>{t.newWork}</Button>
      </div>
      {items.length === 0 ? <p>{t.empty}</p> : (
        <ul>
          {items.map((m) => (
            <li key={m.id} data-skica-id={m.id}>
              <a href={skicaHref(base, m.id)} aria-label={t.openName(name(m))}>{name(m)}</a>
              <span>{t.edited(when(m.updatedAt))}</span>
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
            <Button tone="danger" onClick={confirm}>{t.confirmYes}</Button>
          </>
        )}
      >
        <p>{t.confirmBody}</p>
      </Dialog>
    </section>
  );
}
