"use client";

// IDE-S9: "Nastavi ovdje" when another device edited the work after this one. Nothing moves without the press.
import { Button } from "@ductura/ui";
import { useSyncExternalStore } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditor } from "@/components/editor/LocalDocument";

import { elsewhereOf, watchElsewhere } from "./elsewhere";
import { elsewhereHr as t } from "./messages.hr";
import styles from "./ElsewhereOffer.module.css";

export function ElsewhereOfferHost() {
  return <ElsewhereOffer editor={useLocalEditor()} />;
}

export function ElsewhereOffer({ editor }: { editor: object | null }) {
  const offer = useSyncExternalStore(watchElsewhere, () => elsewhereOf(editor), () => null);
  useEscLayer(offer !== null, () => offer?.stay(), { background: true });
  if (offer === null) return null;
  return (
    <div className={styles.banner} role="status" data-elsewhere="">
      <span>{t.title}</span>
      <span className={styles.grow} />
      <Button size="dense" onClick={() => { offer.go(); }}>{t.go}</Button>
      <Button tone="quiet" size="dense" onClick={offer.stay}>{t.stay}</Button>
    </div>
  );
}
