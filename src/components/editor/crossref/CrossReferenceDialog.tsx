"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Popover } from "@ductura/ui";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

import { brokenCrossReferences, crossReferenceTargets, type CrossReferenceTarget } from "@/editor/cross-references";
import { useEscLayer } from "../esc-layers";
import { OglEmpty, OglEntry, OglModal, OglNote } from "../ogl-modal/OglModal";
import { FormulaDrawing } from "./FormulaDrawing";
import { crossReferenceMessages as t } from "./messages.hr";
import styles from "./CrossReferenceDialog.module.css";

type InsertProps = {
  mode: "insert";
  document: ProseMirrorNode;
  onInsert: (targetId: string) => boolean;
  /** ED-POB-126: choose the place by clicking it on the sheet. */
  onPick?: () => void;
  /** ED-POB-40: goes to a broken reference and opens it, where it is repaired. */
  onRepair?: (pos: number) => void;
  includeFirstLevelChapters?: boolean;
  onClose: () => void;
};
type ReadProps = {
  mode: "read";
  document: ProseMirrorNode;
  anchor: HTMLElement | null;
  targetId: string;
  onFollow: (targetId: string, touch: boolean) => boolean | void;
  onRemove?: () => boolean;
  /** ED-POB-96: points the reference to another place; absent, the work cannot be written. */
  onChange?: (targetId: string) => boolean;
  includeFirstLevelChapters?: boolean;
  onClose: () => void;
};

/** Inserting opens the sample's window; a marker already in the text keeps its small popover. */
export function CrossReferenceDialog(props: InsertProps | ReadProps) {
  return props.mode === "insert" ? <InsertReference {...props} /> : <ReadReference {...props} />;
}

/** The places a reference can point to, by group. */
function sectionsOf(document: ProseMirrorNode, includeFirstLevelChapters: boolean | undefined) {
  const options = crossReferenceTargets(document)
    .filter(({ inPicker, group }) => inPicker || (includeFirstLevelChapters && group === "chapters"));
  return Object.entries(t.groups).map(([group, label]) => ({
    label,
    items: options.filter((target) => target.group === group),
  })).filter(({ items }) => items.length > 0);
}

function TargetName({ target: { label, tex } }: { target: CrossReferenceTarget }) {
  return <>{label}{tex && <> <FormulaDrawing tex={tex} /></>}</>;
}

function InsertReference({ document, onInsert, onPick, onRepair, includeFirstLevelChapters, onClose }: InsertProps) {
  const [error, setError] = useState(false);
  const sections = sectionsOf(document, includeFirstLevelChapters);
  const broken = onRepair ? brokenCrossReferences(document) : [];
  return (
    <OglModal title={t.title} onClose={onClose} error={error ? t.insertUnavailable : undefined}>
      {sections.length === 0 && <OglEmpty>{t.empty}</OglEmpty>}
      {onRepair && broken.length > 0 && (
        <section aria-label={t.broken}>
          <h3>{t.broken}</h3>
          {broken.map(({ pos, before }) => <OglEntry key={pos} icon="TriangleAlert" title={before ? t.brokenAfter(before) : t.brokenAlone}
            small={t.missing} onClick={() => onRepair(pos)} />)}
        </section>
      )}
      {onPick && sections.length > 0 && <OglEntry icon="Search" title={t.pick} small={t.pickHint} onClick={onPick} />}
      {sections.map(({ label, items }) => (
        <section aria-label={label} key={label}>
          <h3>{label}</h3>
          {items.map((target) => <OglEntry key={target.id} icon="Hash" title={<TargetName target={target} />}
            onClick={() => { if (onInsert(target.id)) onClose(); else setError(true); }} />)}
        </section>
      ))}
      {sections.length > 0 && <OglNote>{t.hint}</OglNote>}
    </OglModal>
  );
}

function ReadReference(props: ReadProps) {
  const [error, setError] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const touched = useRef(false);
  const firstOption = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLDivElement>(null);
  const anchor = useMemo(() => ({ current: props.anchor }), [props.anchor]);
  const targets = crossReferenceTargets(props.document);
  useEscLayer(true, props.onClose, { popover: true, returnTo: () => props.anchor });

  useEffect(() => {
    // Never put initial focus on the destructive action of a broken link.
    const frame = requestAnimationFrame(() => { (firstOption.current ?? choices.current?.querySelector("button"))?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(frame);
  }, [props.anchor, choosing]);

  function finish(applied: boolean) {
    if (applied) props.onClose();
    else setError(true);
  }

  const target = targets.find(({ id }) => id === props.targetId);
  const remove = props.onRemove;
  const { onChange } = props;
  const sections = onChange ? sectionsOf(props.document, props.includeFirstLevelChapters)
    .map((section) => ({ ...section, items: section.items.filter(({ id }) => id !== props.targetId) })).filter(({ items }) => items.length > 0) : [];
  // A new window, so that it is placed again by its own size.
  if (choosing && onChange) return (
    <Popover key="choose" open label={t.change} anchor={anchor} onClose={props.onClose}>
      <div className={styles.choose} ref={choices}>
        {sections.map(({ label, items }) => (
          <section aria-label={label} key={label}>
            <h3>{label}</h3>
            {items.map((item) => <OglEntry key={item.id} icon="Hash" title={<TargetName target={item} />}
              onClick={() => finish(onChange(item.id))} />)}
          </section>
        ))}
      </div>
      {error && <p className={styles.error} role="alert">{t.unavailable}</p>}
      <div className={styles.actions}><button type="button" className={styles.lnk} onClick={() => { setError(false); setChoosing(false); }}>{t.back}</button></div>
    </Popover>
  );
  return (
    <Popover key="read" open label={t.title} anchor={anchor} onClose={props.onClose}>
      <p className={styles.name}>{t.title}</p>
      <p className={styles.text}>
        {target ? (target.group === "chapters" ? `${t.heading} ${target.label}` : <TargetName target={target} />) : t.missing}
      </p>
      {target && <p className={styles.hint}>{t.hint}</p>}
      {error && <p className={styles.error} role="alert">{t.unavailable}</p>}
      <div className={styles.actions}>
        {target && <button type="button" className={styles.lnk} ref={firstOption}
          onPointerDown={(event) => { touched.current = event.pointerType === "touch"; }}
          onClick={(event) => {
            if (props.onFollow(target.id, event.detail > 0 && touched.current) === false) setError(true);
          }}>{t.follow}</button>}
        {sections.length > 0 && <button type="button" className={styles.lnk} ref={target ? undefined : firstOption}
          onClick={() => { setError(false); setChoosing(true); }}>{t.change}</button>}
        {remove && <button type="button" className={styles.lnk} onClick={() => finish(remove())}>{t.remove}</button>}
      </div>
    </Popover>
  );
}
