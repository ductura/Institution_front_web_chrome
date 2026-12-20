import { useId, type ChangeEvent, type InputHTMLAttributes, type Ref } from "react";

import { DateTimeInput } from "./DateTimeInput";
import { FileInput } from "./FileInput";
import type { DateTimeKind } from "./hr-datetime";
import styles from "./TextField.module.css";

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  hint?: string;
  /** Shown under the field and announced with it; marks the field invalid. */
  error?: string;
  busy?: boolean;
  /** Marks the field invalid without a message under it (the prototype's toast + aria-invalid). */
  invalid?: boolean;
  ref?: Ref<HTMLInputElement>;
};

export function TextField({ label, hint, error, busy = false, invalid = false, className, type, ...rest }: TextFieldProps) {
  const id = useId();
  const note = error ?? hint;
  const common = {
    id,
    readOnly: busy || rest.readOnly,
    "aria-busy": busy || undefined,
    "aria-invalid": error || invalid ? true : rest["aria-invalid"],
    "aria-describedby": [note && `${id}-note`, rest["aria-describedby"]].filter(Boolean).join(" ") || undefined,
  } as const;
  return (
    <div className={[styles.field, className].filter(Boolean).join(" ")}>
      <label htmlFor={id} className={styles.label}>{label}</label>
      {type === "file" ? (
        <FileInput {...rest} {...common} />
      ) : type === "date" || type === "time" || type === "datetime-local" ? (
        <DateTimeInput
          {...(rest as Omit<typeof rest, "value" | "defaultValue" | "onChange" | "name">)}
          {...common}
          type={type as DateTimeKind}
          className={styles.input}
          value={rest.value === undefined ? undefined : String(rest.value)}
          defaultValue={rest.defaultValue === undefined ? undefined : String(rest.defaultValue)}
          onChange={rest.onChange as ((event: ChangeEvent<HTMLInputElement>) => void) | undefined}
          name={rest.name}
        />
      ) : (
        <input {...rest} {...common} type={type} className={styles.input} />
      )}
      {note && <p id={`${id}-note`} className={styles.note} data-error={error ? "" : undefined}>{note}</p>}
    </div>
  );
}
