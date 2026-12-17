import type { HTMLAttributes, ReactNode } from "react";

import styles from "./Panels.module.css";

/**
 * ED-OGL-5: React ports of the sample editor's panel helpers (workspace.js `titleRow`, `infoBox`, `entry`, `note`, `empty`).
 * Presentation only; the panels pass their own data and handlers. Never put a dot "·" in the text.
 */
export function Stack({ children }: { children: ReactNode }) {
  return <div className={styles.stack}>{children}</div>;
}

export function TitleRow({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={styles.titleRow}><h3>{title}</h3>{children}</div>;
}

export function InfoBox({ title, children, ...rest }: { title?: string; children: ReactNode } & HTMLAttributes<HTMLElement>) {
  return <section className={styles.infoBox} {...rest}>{title ? <b>{title}</b> : null}{children}</section>;
}

/** A row of a panel: the name, a small line under it and something at the end. A button when it has a handler. */
export function Entry({ title, hint, end, onClick, ...rest }: {
  title: ReactNode; hint?: ReactNode; end?: ReactNode; onClick?: () => void;
} & { "data-entry"?: string }) {
  const body = <>
    <span><b>{title}</b>{hint ? <small>{hint}</small> : null}</span>
    {end}
  </>;
  return onClick
    ? <button type="button" className={styles.entry} onClick={onClick} {...rest}>{body}</button>
    : <div className={styles.entry} {...rest}>{body}</div>;
}

export function Note({ children }: { children: ReactNode }) {
  return <p className={styles.note}>{children}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

export function State({ state, children }: { state: string; children: ReactNode }) {
  return <span className={styles.state} data-state={state}>{children}</span>;
}
