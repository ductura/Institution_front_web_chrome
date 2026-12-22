import { useId, type ReactNode } from "react";
import styles from "./history.module.css";

/** Flat sections following the student's receipt, including retry and withdrawal states. */
export default function ReceiptSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.section}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
