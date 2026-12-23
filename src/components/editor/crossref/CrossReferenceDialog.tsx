"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Popover, type PopoverProps } from "@ductura/ui";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { crossReferenceTargets } from "@/editor/cross-references";
import { useEscLayer } from "../esc-layers";
import { crossReferenceMessages as t } from "./messages.hr";
import styles from "./CrossReferenceDialog.module.css";

type CrossReferenceDialogProps = {
  document: ProseMirrorNode;
  anchor: HTMLElement | null;
  onClose: () => void;
} & (
  | { mode: "insert"; getAnchorRect: NonNullable<PopoverProps["getAnchorRect"]>; onInsert: (targetId: string) => boolean; includeFirstLevelChapters?: boolean }
  | { mode: "read"; targetId: string; onFollow: (targetId: string, touch: boolean) => boolean | void; onRemove?: () => boolean }
);

export function CrossReferenceDialog(props: CrossReferenceDialogProps) {
  const [error, setError] = useState(false);
  const touched = useRef(false);
  const firstOption = useRef<HTMLButtonElement>(null);
  const anchor = useMemo(() => ({ current: props.anchor }), [props.anchor]);
  const targets = crossReferenceTargets(props.document);
  useEscLayer(true, props.onClose, { popover: true, returnTo: () => props.anchor });

  useEffect(() => {
    // Never put initial focus on the destructive action of a broken link.
    const frame = requestAnimationFrame(() => { firstOption.current?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [props.mode, props.anchor]);

  function finish(applied: boolean) {
    if (applied) props.onClose();
    else setError(true);
  }

  if (props.mode === "read") {
    const target = targets.find(({ id }) => id === props.targetId);
    const remove = props.onRemove;
    return (
      <Popover open label={t.title} anchor={anchor} onClose={props.onClose}>
        <p className={styles.name}>{t.title}</p>
        <p className={styles.text}>
          {target ? (target.group === "chapters" ? `${t.heading} ${target.label}` : target.label) : t.missing}
        </p>
        {target && <p className={styles.hint}>{t.hint}</p>}
        {error && <p className={styles.error} role="alert">{t.unavailable}</p>}
        <div className={styles.actions}>
          {target && <button type="button" className={styles.lnk} ref={firstOption}
            onPointerDown={(event) => { touched.current = event.pointerType === "touch"; }}
            onClick={(event) => {
              if (props.onFollow(target.id, event.detail > 0 && touched.current) === false) setError(true);
            }}>{t.follow}</button>}
          {remove && <button type="button" className={styles.lnk} onClick={() => finish(remove())}>{t.remove}</button>}
        </div>
      </Popover>
    );
  }

  const options = targets.filter(({ inPicker, group }) => inPicker || (props.includeFirstLevelChapters && group === "chapters"));
  const sections = Object.entries(t.groups).map(([group, label]) => ({
    label,
    items: options.filter((target) => target.group === group),
  })).filter(({ items }) => items.length > 0);
  const first = sections[0]?.items[0];
  return (
    <Popover open label={t.title} anchor={anchor} getAnchorRect={props.getAnchorRect} onClose={props.onClose}>
      <h3 className={styles.title}>{t.title}</h3>
      <p className={styles.hint}>{t.hint}</p>
      {error && <p className={styles.error} role="alert">{t.unavailable}</p>}
      {options.length === 0 && <p className={styles.hint}>{t.empty}</p>}
      {sections.map(({ label, items }) => (
        <section aria-label={label} key={label}>
          <h4 className={styles.title}>{label}</h4>
          {items.map((target) => <Button key={target.id} className={styles.option} tone="quiet"
            ref={target === first ? firstOption : undefined}
            onClick={() => finish(props.onInsert(target.id))}>{target.label}</Button>)}
        </section>
      ))}
    </Popover>
  );
}
