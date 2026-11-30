import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";

import styles from "./Button.module.css";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /**
   * The prototype's buttons (VIZ-0): primary (gold), secondary (outlined),
   * ghost (underlined text). "quiet" is the older name of secondary and looks the same.
   * danger: sign-out and deletions, never gold (dark glass, error colour).
   * segment: one choice of a few, the glass switch; put the buttons in a `.segmented` group.
   */
  tone?: "primary" | "secondary" | "quiet" | "ghost" | "segment" | "danger";
  /** regular: 44 px, 14 px sides; small: 44 px, 10 px sides; dense: 32 px for dense bars. */
  size?: "regular" | "small" | "dense";
  /** Work in progress: the button stays focusable but does nothing (aria-disabled). */
  busy?: boolean;
  /** Success: the label gives way to a check and the button pulses once; the caller clears it after ~1.6 s. */
  done?: boolean;
  /** Visible text while busy (e.g. "Spremam"). Stacked with the normal label in one grid cell, so the width never changes. */
  busyLabel?: ReactNode;
  /** Visible text after success (e.g. "Spremljeno"); same cell as the other labels. */
  doneLabel?: ReactNode;
  /** React 19 passes a ref as a prop; a dialog's initialFocus points here (WEB-04). */
  ref?: Ref<HTMLButtonElement>;
};

export function Button({
  tone = "primary",
  size = "regular",
  busy = false,
  done = false,
  busyLabel,
  doneLabel,
  children,
  type = "button",
  className,
  onClick,
  "aria-disabled": ariaDisabled,
  ...rest
}: ButtonProps) {
  const labelled = busyLabel !== undefined || doneLabel !== undefined;
  const active =
    busy && busyLabel !== undefined
      ? "busy"
      : done && !busy && doneLabel !== undefined
        ? "done"
        : "idle";
  const slot = (name: string, content: ReactNode) =>
    content === undefined ? null : (
      <span
        key={name}
        data-label={name}
        data-hidden={active === name ? undefined : ""}
        aria-hidden={active === name ? undefined : true}
      >
        {content}
      </span>
    );
  return (
    <button
      {...rest}
      type={type}
      className={[styles.button, className].filter(Boolean).join(" ")}
      data-tone={tone}
      data-size={size === "regular" ? undefined : size}
      aria-busy={busy || undefined}
      data-labelled={labelled ? "" : undefined}
      data-done={done && !busy ? "" : undefined}
      // The caller's own aria-disabled (a step that is not open yet, the prototype's dimmed "Dalje") shows as well.
      aria-disabled={
        busy || ariaDisabled === true || ariaDisabled === "true" || undefined
      }
      // aria-disabled alone would still submit a form: a busy click does nothing.
      onClick={busy ? (event) => event.preventDefault() : onClick}
    >
      {labelled ? (
        <span className={styles.labels}>
          {slot("idle", children)}
          {slot("busy", busyLabel)}
          {slot("done", doneLabel)}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
