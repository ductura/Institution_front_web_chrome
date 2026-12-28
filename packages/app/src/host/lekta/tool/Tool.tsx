import { FileInput, Select } from "@ductura/ui";
import { Children, Fragment, useId, type ReactNode } from "react";

import { ICONS, LookPage } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import type { ReportProfileInfo } from "../izvjestaj/model";
import { Drawing, type ToolKind } from "./Drawing";
import styles from "./tool.module.css";

export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
/** The same sentence with its figures set large. */
export const figures = (text: string, values: Record<string, string | number>): ReactNode =>
  text.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return key === undefined ? <Fragment key={i}>{part}</Fragment> : <b key={i}>{String(values[key] ?? "")}</b>;
  });
export const label = (map: Record<string, string>, key: string): string => map[key] ?? key;

type Text = { readonly title: string; readonly lead: string; readonly privacy: string; readonly back: string };

/** A page of one Lekta tool: what goes in on the left, what comes out on the right. */
export function ToolPage({ title, text, toolsHref, children }: { title: string; text: Text; toolsHref: string | undefined; children: ReactNode }) {
  return (
    <LookPage title={title} sub={text.lead} back={toolsHref ? { href: toolsHref, label: text.back, inBar: true } : undefined}>
      {children}
    </LookPage>
  );
}

/** What is given to a tool beside what it gives back. Until there is a result, a drawing shows what the tool does. */
export function Work({ kind, form, children }: { kind: ToolKind; form: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.work}>
      <div className={styles.form}>{form}</div>
      <div>{Children.toArray(children).length > 0 ? children : <div className={styles.blank}><Drawing kind={kind} /></div>}</div>
    </div>
  );
}

/** A result, on the page's own ground; on white paper (`paper`) only when it is text for the student's work. */
export function Sheet({ title, paper = false, children }: { title: string; paper?: boolean; children: ReactNode }) {
  const id = useId();
  return <section className={paper ? `${styles.sheet} ${styles.leaf}` : styles.sheet} aria-labelledby={id}><h2 id={id}>{title}</h2>{children}</section>;
}

/** A part of a result that folds: its name, how many, and what it holds. */
export function Fold({ name, open = false, className, children }: { name: ReactNode; open?: boolean; className?: string | undefined; children: ReactNode }) {
  return <details open={open} className={className}><summary>{name}{ICONS.arrow}</summary>{children}</details>;
}

export function Files({ name, text, hint, accept = ".docx", multiple, onFiles }: {
  name: string; text: string; hint?: string; accept?: string; multiple?: boolean; onFiles: (files: File[]) => void;
}) {
  const id = useId();
  return (
    <div className={styles.file}>
      <label htmlFor={id}>{text}</label>
      <FileInput id={id} name={name} accept={accept} multiple={multiple} aria-describedby={hint === undefined ? undefined : `${id}-hint`}
        onChange={(event) => onFiles([...(event.currentTarget.files ?? [])])} />
      {hint === undefined ? null : <p id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}

type RulesText = {
  readonly heading: string; readonly unit: string; readonly study: string; readonly hint: string;
  readonly status: Record<string, string>; readonly workTypes: Record<string, string>;
};

/** The faculty and the study whose rules Lekta measures by. */
export function Rules({ text, units, unitId, onUnit, studies, profileId, onProfile }: {
  text: RulesText; units: readonly { id: string; name: string }[]; unitId: string; onUnit: (id: string) => void;
  studies: readonly ReportProfileInfo[]; profileId: string; onProfile: (id: string) => void;
}) {
  return (
    <div>
      <h2>{text.heading}</h2>
      <Select label={text.unit} name="unit" value={unitId} options={units.map((u) => ({ value: u.id, label: u.name }))}
        onChange={(event) => onUnit(event.target.value)} />
      <Select label={text.study} name="profile" value={profileId} hint={text.hint}
        options={studies.map((p) => ({
          value: p.id,
          label: `${p.programs.join(", ") || p.unitName}: ${p.workTypes.map((w) => label(text.workTypes, w)).join(", ")} (${label(text.status, p.status)})`,
        }))}
        onChange={(event) => onProfile(event.target.value)} />
    </div>
  );
}

/** The start of the work, its stop while it runs, and what is happening. */
export function Run({ text, busy, onRun, stop, onStop, status, part, again }: {
  text: string; busy: boolean; onRun: () => void; stop?: string; onStop?: () => void; status: string; part?: string;
  /** There is a result with a main button of its own, so this one steps back. */
  again?: boolean;
}) {
  return (
    <div className={styles.run}>
      <button type="button" className={again ? look.btn : `${look.btn} ${look.main}`} disabled={busy} onClick={onRun}>{text}{again ? ICONS.arrow : null}</button>
      {busy && stop !== undefined ? <button type="button" className={look.btn} onClick={onStop}>{stop}</button> : null}
      <p role="status" data-part={part}>{status}</p>
    </div>
  );
}
