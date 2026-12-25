import type { HTMLAttributes, ReactNode } from "react";

import { PanelIcon, type PanelGlyph } from "./icons";
import styles from "./Panels.module.css";

/**
 * ED-OGL-5: React ports of the sample editor's panel helpers (workspace.js `titleRow`, `infoBox`, `entry`, `note`, `empty`, `row`).
 * Same markup and order as the sample; the panels pass their own data and handlers. Never put a dot "·" in the text.
 */
export function Stack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>;
}

/** `titleRow(t, more)`: `div.flex.between > h3 + more`. `data-ogl` keeps the older panel rules off its heading and buttons (prototype-look.css). */
export function TitleRow({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={styles.titleRow} data-ogl=""><h3>{title}</h3>{children}</div>;
}

/** Uredjivac-paneli: rows that belong together under a quiet name. */
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <div className={styles.cluster} role="group" aria-label={title}><p>{title}</p>{children}</div>;
}

/** `infoBox(t, b)`: `div.infoBox > b + p`. */
export function InfoBox({ title, children, ...rest }: { title?: string; children: ReactNode } & HTMLAttributes<HTMLElement>) {
  return <div className={styles.infoBox} {...rest}>{title ? <b>{title}</b> : null}<p>{children}</p></div>;
}

/**
 * `entry(a, ic, t, small)`: the glyph, `span > b + small`, then the ChevronRight (15 px). A button when it has a handler;
 * a row with something of ours at its end (`end`) takes that in place of the chevron.
 */
export function Entry({ title, hint, end, icon, on, onClick, ...rest }: {
  title: ReactNode; hint?: ReactNode; end?: ReactNode; icon?: PanelGlyph; on?: boolean; onClick?: () => void;
} & { "data-entry"?: string }) {
  const cls = on ? `${styles.entry} ${styles.on}` : styles.entry;
  const body = <>
    {icon ? <PanelIcon name={icon} /> : null}
    <span><b>{title}</b>{hint ? <small>{hint}</small> : null}</span>
    {end ?? <PanelIcon name="ChevronRight" size={15} />}
  </>;
  return onClick
    ? <button type="button" className={cls} onClick={onClick} {...rest}>{body}</button>
    : <div className={cls} {...rest}>{body}</div>;
}

/** `note(t)`: `p.note > Info(15) + text`. */
export function Note({ children }: { children: ReactNode }) {
  return <p className={styles.note}><PanelIcon name="Info" size={15} />{children}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className={styles.empty}>{children}</div>;
}

/** `div.innerTitle`: the name of the work under the title row. */
export function InnerTitle({ children }: { children: ReactNode }) {
  return <div className={styles.innerTitle}>{children}</div>;
}

/** `row(a, ic, t, small)`: the glyph, `span`, and the value as a small chip at the end. Not a button here when it has no handler. */
export function Row({ icon, title, small, onClick }: { icon: PanelGlyph; title: string; small?: string; onClick?: () => void }) {
  const body = <><PanelIcon name={icon} /><span>{title}</span>{small ? <small>{small}</small> : null}</>;
  return onClick
    ? <button type="button" className={styles.row} onClick={onClick}>{body}</button>
    : <div className={styles.row}>{body}</div>;
}

/** `icon(a, ic, t)`: the sample's `.ib` icon button, named by `label` for screen readers and as its tooltip. */
export function IconButton({ icon, label, onClick }: { icon: PanelGlyph; label: string; onClick: () => void }) {
  return <button type="button" className={styles.ib} aria-label={label} title={label} onClick={onClick}><PanelIcon name={icon} /></button>;
}

export function State({ state, children }: { state: string; children: ReactNode }) {
  return <span className={styles.state} data-state={state}>{children}</span>;
}

/** `quiet(a, t, ic)`: the sample's quiet button (glyph 16 px before the text). Used for "Umetni navod" and "Detalji". */
export function QuietButton({ icon, trailing, children, className, ...rest }: {
  icon?: PanelGlyph; trailing?: PanelGlyph; className?: string; children: ReactNode;
} & Omit<HTMLAttributes<HTMLButtonElement>, "className"> & { "aria-disabled"?: "true"; "aria-expanded"?: boolean }) {
  return <button type="button" className={className ? `${styles.quiet} ${className}` : styles.quiet} {...rest}>
    {icon ? <PanelIcon name={icon} /> : null}{children}{trailing ? <PanelIcon name={trailing} /> : null}
  </button>;
}
