"use client";

// ED-OGL-7: the sample's modal and its markup helpers (ogledni-rad workspace.js `show`, `icon`, `btn`, `entry`, `field`, `select`,
// `checkbox`, `footer`, `titleRow`, `note`, `empty`), as React. Same structure, same classes, same icons; the CSS is OglModal.module.css.
import { CloseButton } from "@ductura/ui";
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from "react";

import { OGL_GLYPHS } from "./ogl-glyphs";
import styles from "./OglModal.module.css";

export const oglStyles = styles;

/** The sample's `svg(k, size)`: a Lucide glyph at 24x24, stroke 1.75, hidden from assistive tech. */
export function OglIcon({ name, size = 18 }: { name: keyof typeof OGL_GLYPHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: OGL_GLYPHS[name] ?? "" }} />
  );
}

/** `<dialog id="modal" class="wide?"><header><h2/>` + close `.ib` + `</header><div class="modalBody">…<p id="error" role="alert"/>`. */
export function OglModal({ title, wide, size, onClose, initialFocus, error, closeLabel = "Zatvori", children }: {
  title: string; wide?: boolean; /** `compare`: room for two sheets side by side. */ size?: "compare"; onClose: () => void; initialFocus?: RefObject<HTMLElement | null>; /** `null`: the content carries the window's one alert itself. */ error?: string | null; closeLabel?: string; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // A window can open over another one, so each names itself by its own heading.
  const headingId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const before = document.activeElement;
    if (!dialog.open) dialog.showModal();
    initialFocus?.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
      // The window is already off the page here, so the browser does not give the focus back by itself.
      const now = document.activeElement;
      if (now && now !== document.body && !dialog.contains(now)) return;
      if (before instanceof HTMLElement && before !== document.body && before.isConnected) before.focus();
    };
  }, [initialFocus]);
  return (
    <dialog ref={ref} className={`${styles.modal} ${wide || size ? styles.wide : ""} ${size ? styles[size] : ""}`} aria-labelledby={headingId}
      // React passes the cancel of a dialog opened inside this one up to here: one Esc closes only the window it belongs to.
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); onClose(); }}>
      <header>
        <h2 id={headingId}>{title}</h2>
        <CloseButton type="button" className={styles.ib} aria-label={closeLabel} title={closeLabel} onClick={onClose} />
      </header>
      <div className={styles.modalBody}>
        {children}
        {error === null ? null : <p className={styles.error} role="alert">{error ?? ""}</p>}
      </div>
    </dialog>
  );
}

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "type">;

/** `quiet`, `soft` and `primary` of the sample: a button with an optional icon in front. */
export function OglButton({ kind, icon, children, ...rest }: ButtonProps & { kind: "quiet" | "soft" | "primary"; icon?: string }) {
  return <button type="button" className={styles[kind]} {...rest}>{icon ? <OglIcon name={icon} /> : null}{children}</button>;
}

/** The sample's `icon(a, glyph, label, cls)`: an `.ib` with the label as name and title. */
export function OglIconButton({ icon, label, tiny, ...rest }: ButtonProps & { icon: string; label: string; tiny?: boolean }) {
  return <button type="button" className={`${styles.ib} ${tiny ? styles.tiny : ""}`} aria-label={label} title={label} {...rest}><OglIcon name={icon} /></button>;
}

/** `entry(a, icon, title, small)`: `<button class="entry"><svg/><span><b/><small/></span><svg chevron/></button>`. */
export function OglEntry({ icon, title, small, ...rest }: Omit<ButtonProps, "title"> & { icon: string; title: ReactNode; small?: string }) {
  return (
    <button type="button" className={styles.entry} {...rest}>
      <OglIcon name={icon} />
      <span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      <OglIcon name="ChevronRight" size={15} />
    </button>
  );
}

export function OglField({ name, children }: { name: ReactNode; children: ReactNode }) {
  return <label className={styles.field}><span>{name}</span>{children}</label>;
}

export function OglCheck({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: () => void; disabled?: boolean }) {
  return <label className={styles.check}><input type="checkbox" checked={checked} disabled={disabled} onChange={onChange} />{label}</label>;
}

/** `footer(a, t, ic, back, label)`: `<div class="foot">` + quiet back + primary. */
export function OglFoot({ children, stays }: { children: ReactNode; /** Keeps the buttons in view while the window scrolls. */ stays?: boolean }) {
  return <div className={stays ? `${styles.foot} ${styles.stays}` : styles.foot}>{children}</div>;
}

export function OglTitleRow({ title }: { title: string }) {
  return <div className={`${styles.flex} ${styles.between}`}><h3>{title}</h3></div>;
}

export function OglNote({ children }: { children: ReactNode }) {
  return <p className={styles.note}><OglIcon name="Info" size={15} />{children}</p>;
}

/** `infoBox(t, b)`: `<div class="infoBox"><b>t</b><p>b</p></div>`. */
export function OglInfoBox({ title, body }: { title: string; body?: string }) {
  return <div className={styles.infoBox}><b>{title}</b>{body ? <p>{body}</p> : null}</div>;
}

export function OglEmpty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}
