import { Button, CalmRow } from "@ductura/ui";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { RowAction } from "../institution/RowAction";
import { settingName } from "../setting-names";
import styles from "./setting-rows.module.css";

export type RowNote = { tone: "ok" | "bad"; text: string };

type Action = { label: string; onPress: () => void };

/** What the row hands to its control: the label and the hint are already in the row, the control only points to them. */
export type ControlProps = { id: string; "aria-describedby": string; "aria-invalid": true | undefined };

/**
 * One setting as one line of a list: the name on the left, where the value comes from and its limits beneath, the
 * control on the right. "Save" appears under the control only once `save` is given, that is, when the value differs.
 */
export function SettingRow({ settingKey, meta, control, wide = false, fixed = false, busy = false, busyText, note, reset, save }: {
  settingKey: string; meta: ReactNode; control: (props: ControlProps) => ReactNode;
  /** A control that names its value (a list of choices) is wider than one that holds a number; "names" fits long names. */
  wide?: boolean | "names"; fixed?: boolean; busy?: boolean; busyText: string; note: RowNote | null; reset?: Action | undefined; save?: Action | undefined;
}) {
  const id = useId();
  const bad = note?.tone === "bad";
  const wasBusy = useRef(false);
  // Saving disables the pressed control, which drops the focus: it returns to the field, unless the reader moved on.
  useEffect(() => {
    if (wasBusy.current && !busy) {
      const field = document.getElementById(id);
      const active = document.activeElement;
      if (active === null || active === document.body || field?.closest("li")?.contains(active)) field?.focus();
    }
    wasBusy.current = busy;
  }, [busy, id]);
  const line = busy || note !== null || save !== undefined;
  return (
    <CalmRow
      className={styles.setting ?? ""}
      marks={{ "data-setting": settingKey }}
      title={<label className={styles.name} htmlFor={id}>{settingName(settingKey)}</label>}
      meta={<span id={`${id}-meta`}>{meta}</span>}
      actions={
        <>
          {reset !== undefined && <RowAction disabled={busy} onClick={reset.onPress}>{reset.label}</RowAction>}
          <span className={styles.control} data-wide={wide || undefined} data-fixed={fixed || undefined}>
            {control({ id, "aria-describedby": bad ? `${id}-meta ${id}-note` : `${id}-meta`, "aria-invalid": bad || undefined })}
          </span>
        </>
      }
      details={line ? (
        <div className={styles.line}>
          {busy && <p role="status">{busyText}</p>}
          {!busy && note !== null && <p id={`${id}-note`} className={bad ? "err" : undefined} role={bad ? "alert" : "status"}>{note.text}</p>}
          {save !== undefined && <Button tone="secondary" size="small" busy={busy} onClick={save.onPress}>{save.label}</Button>}
        </div>
      ) : undefined}
    />
  );
}
