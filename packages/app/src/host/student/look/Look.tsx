"use client";

import { useRef, type ReactNode } from "react";

import { ChosenMark } from "../../settings/display/IconSelection";
import styles from "./look.module.css";
import { lookText as t } from "./messages.hr";

const icon = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
/** The few line icons of the look, drawn in the colour and size of what they stand in. */
export const ICONS = {
  arrow: icon("M5 12h14M13 6l6 6-6 6"),
  back: icon("M19 12H5M11 6l-6 6 6 6"),
  tick: icon("M20 6 9 17l-5-5"),
  plus: icon("M12 5v14M5 12h14"),
  close: icon("M6 6l12 12M18 6 6 18"),
} as const;

/** The search field in the header of a page. Escape and the cross empty it. */
export function Find({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  const searching = value.trim() !== "";
  return (
    <search className={styles.find}>
      <ChosenMark slot="find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg></ChosenMark>
      <input ref={field} type="search" value={value} placeholder={label} aria-label={label} autoComplete="off" enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !searching || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onChange("");
        }} />
      {searching ? <button type="button" aria-label={t.findClear} onClick={() => { onChange(""); field.current?.focus(); }}><ChosenMark slot="clear">{ICONS.close}</ChosenMark></button> : null}
    </search>
  );
}

export type LookPageProps = {
  readonly arrange?: (header:ReactNode, children:ReactNode)=>ReactNode;
  readonly title: ReactNode;
  /** One quiet line under the title. */
  readonly sub?: ReactNode;
  /** Where the page was opened from. */
  readonly back?: { readonly href: string; readonly label: string; /** The phone's top bar has an arrow to the same page, so this one is left out there. */ readonly inBar?: true } | undefined;
  /** The search field and the page's own buttons, right of the title (on a phone below it). */
  readonly actions?: ReactNode;
  /** "narrow": one column of text or a form. */
  readonly width?: "wide" | "narrow";
  /** Izgled A: rows on thin lines, no grey fills or frames. */
  readonly plain?: boolean;
  readonly children?: ReactNode;
};

/** A student's page: the serif title, a quiet line, the actions beside it, and the page itself. */
export function LookPage({ arrange,title, sub, back, actions, width = "wide", plain = false, children }: LookPageProps) {
  const header = <header>
          <div><h1>{title}</h1>{sub === undefined || sub === null ? null : <p className={styles.quiet}>{sub}</p>}</div>
          {actions}
        </header>;
  return (
    <div className={styles.root} data-width={width} data-plain={plain ? "" : undefined}>
      <div className={styles.mz} data-task-desk={arrange ? "true" : undefined}>
        {back === undefined ? null : <a className={styles.back} data-in-bar={back.inBar} href={back.href}>{ICONS.back}{back.label}</a>}
        {arrange ? arrange(header, children) : <>{header}{children}</>}
      </div>
    </div>
  );
}

/** One line of the list of facts (`dl.facts`): its name and its value. */
export const Fact = ({ name, children }: { name: string; children: ReactNode }) => <><dt>{name}</dt><dd>{children}</dd></>;
