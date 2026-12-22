import { LinkArrow } from "@ductura/ui";
import type { ComponentProps } from "react";

import styles from "./RowAction.module.css";

type RowActionProps = Omit<ComponentProps<"button">, "className"> & {
  /** The action opens something or leads on. An action done at once, and a way out of a form, carries no arrow. */
  readonly opens?: boolean;
};

/**
 * The quiet action of a row on the administrator's pages (Daniel 21. 12., variant A): text without a frame, with a
 * gold arrow when it opens something. The gold button stays for the page's main action and for an open form.
 */
export function RowAction({ opens = false, type = "button", children, ...rest }: RowActionProps) {
  return (
    <button {...rest} type={type} className={styles.action}>
      <span>{children}</span>
      {opens ? <span className={styles.arrow} aria-hidden="true"><LinkArrow /></span> : null}
    </button>
  );
}
