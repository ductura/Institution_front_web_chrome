"use client";

// ED-POB-96: "Uredi" on a link changes its address and text in the small window beside it, not in a dialog over the page.
import { Button, Popover } from "@ductura/ui";
import { useEffect, useRef, useState, type RefObject } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import type { ClickRect } from "../marks/click-rect";
import styles from "../marks/Marks.module.css";
import { linkHr as t } from "./messages.hr";

export function LinkPop({ anchor, rect, initial, initialText, onSave, onClose }: {
  anchor: RefObject<HTMLElement | null>;
  rect: ClickRect;
  initial: string;
  initialText: string;
  /** False for an invalid address, "stale" for a changed document or "refused" for a rejected edit; the window stays open and says so. */
  onSave: (href: string, text: string) => boolean | "stale" | "refused";
  onClose: () => void;
}) {
  const [href, setHref] = useState(initial);
  const [text, setText] = useState(initialText);
  const [error, setError] = useState<string>();
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // The window is hidden until it is placed, and a hidden field takes no focus.
    const frame = requestAnimationFrame(() => first.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, []);
  useEscLayer(true, onClose, { popover: true, returnTo: () => anchor.current });
  const address = href.trim();
  const save = () => {
    if (address === "") return;
    if (address === initial && text === initialText) { onClose(); return; }
    const result = onSave(address, text.trim() === "" ? address : text);
    if (result === true) onClose();
    else setError(result === false ? t.invalid : t[result]);
  };
  const onEnter = (event: React.KeyboardEvent) => { if (event.key === "Enter") { event.preventDefault(); save(); } };
  return (
    // A click back into the work keeps the change; an emptied address changes nothing (the link has its own "Ukloni").
    <Popover open anchor={anchor} getAnchorRect={() => rect} label={t.title} onClose={address === "" ? onClose : save}>
      <div className={styles.pick}>
        <div className={styles.note}>
          <label>{t.address}<input ref={first} type="url" inputMode="url" value={href} placeholder={t.placeholder} autoComplete="off" spellCheck={false}
            aria-invalid={error === t.invalid || undefined} onChange={(event) => { setHref(event.target.value); setError(undefined); }} onKeyDown={onEnter} /></label>
          <label>{t.text}<input type="text" value={text} autoComplete="off" onChange={(event) => { setText(event.target.value); setError(undefined); }} onKeyDown={onEnter} /></label>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className={styles.actions}>
          <Button size="small" disabled={address === ""} onClick={save}>{t.keep}</Button>
          <Button size="small" tone="ghost" onClick={onClose}>{t.cancel}</Button>
        </div>
      </div>
    </Popover>
  );
}
