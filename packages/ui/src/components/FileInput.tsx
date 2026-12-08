"use client";

import { useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type Ref } from "react";

import styles from "./NativeInputs.module.css";

export type FileInputLabels = {
  /** The visible button that opens the file picker. */
  choose: string;
  /** Status text while nothing is chosen. */
  none: string;
  /** Status text for several chosen files, e.g. "Odabrano: 3 datoteke". */
  many: (count: number) => string;
};

/** Croatian by default: the browser's own "Choose File / No file chosen" follows the browser language, not the page. */
export const HR_FILE_LABELS: FileInputLabels = {
  choose: "Odaberite datoteku",
  none: "Datoteka nije odabrana",
  many: (count) => {
    const word = count % 10 === 1 && count % 100 !== 11 ? "datoteka" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "datoteke" : "datoteka";
    return `Odabrano: ${count} ${word}`;
  },
};

export type FileInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue"> & {
  labels?: FileInputLabels;
  ref?: Ref<HTMLInputElement>;
};

const statusOf = (files: FileList | null | undefined, labels: FileInputLabels): string => {
  if (!files || files.length === 0) return labels.none;
  return files.length === 1 ? files[0]!.name : labels.many(files.length);
};

/**
 * A file field whose words are ours: the native input stays in the page (visually hidden, still focusable,
 * so the keyboard, screen readers and Playwright's setInputFiles work on it), and a button plus a status
 * text, announced politely and part of the field's description, replace the browser's English text.
 * The caller names it with a <label htmlFor={id}>; Space or Enter on the focused field opens the picker.
 */
export function FileInput({ labels = HR_FILE_LABELS, className, onChange, ref, id, "aria-describedby": describedBy, disabled, ...rest }: FileInputProps) {
  const own = useId();
  const statusId = `${id ?? own}-status`;
  const inner = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState(labels.none);

  const setRefs = (el: HTMLInputElement | null) => {
    inner.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) (ref as { current: HTMLInputElement | null }).current = el;
  };
  const handle = (event: ChangeEvent<HTMLInputElement>) => {
    // Read before the caller's handler, which often resets the input; the text then keeps naming what was chosen.
    const next = statusOf(event.currentTarget.files, labels);
    setStatus(next);
    onChange?.(event);
  };

  return (
    <span className={[styles.file, className].filter(Boolean).join(" ")} data-disabled={disabled ? "" : undefined}>
      <input
        {...rest}
        ref={setRefs}
        id={id ?? own}
        type="file"
        disabled={disabled}
        className={styles.fileNative}
        aria-describedby={[describedBy, statusId].filter(Boolean).join(" ")}
        onChange={handle}
      />
      <span className={styles.fileButton} aria-hidden="true" onClick={() => { if (!disabled) inner.current?.click(); }}>{labels.choose}</span>
      <span id={statusId} className={styles.fileStatus} aria-live="polite">{status}</span>
    </span>
  );
}

