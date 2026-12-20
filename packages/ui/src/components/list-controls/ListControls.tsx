import type { ReactNode } from "react";

import { Checkbox } from "../Checkbox";
import { Select } from "../Select";
import styles from "./ListControls.module.css";

/** The orders a list may offer; the words are those of the personal view settings (`view.works_sort`). */
export type ListSort = "rok" | "izmjena" | "naziv";

export type ListControlsProps = {
  /** The name of the group, read before its controls. */
  label: string;
  /** Offered only when the list has the data behind every option. */
  sort?: {
    label: string;
    value: ListSort;
    options: readonly { value: ListSort; label: string }[];
    onChange: (value: ListSort) => void;
  };
  /** `view.show_completed`: checked shows submitted works and finished steps. */
  completed?: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
    hint?: string;
  };
  /** Controls the page already has (grouping, a view switch), kept in the same row before these. */
  children?: ReactNode;
  className?: string;
};

/**
 * DIZ-POPISI-KONTROLE: one row of controls above a list, the same on every list page. Controlled: the page keeps the
 * values and applies them, so the personal defaults can be passed in later without a change here. A control
 * whose props are not passed is not shown.
 */
export function ListControls({ label, sort, completed, children, className }: ListControlsProps) {
  return (
    <div role="group" aria-label={label} className={[styles.bar, className].filter(Boolean).join(" ")}>
      {children}
      {sort && (
        <Select className={styles.sort} label={sort.label} value={sort.value} autoComplete="off"
          options={sort.options.map((option) => ({ value: option.value, label: option.label }))}
          onChange={(event) => sort.onChange(event.currentTarget.value as ListSort)} />
      )}
      {completed && (
        <Checkbox className={styles.completed} label={completed.label} checked={completed.checked}
          disabled={completed.disabled} hint={completed.hint}
          onChange={(event) => completed.onChange(event.currentTarget.checked)} />
      )}
    </div>
  );
}
