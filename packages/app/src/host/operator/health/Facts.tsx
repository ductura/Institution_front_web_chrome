import { ListRow, ListRows } from "@ductura/ui";

import styles from "./HealthPage.module.css";
import type { HealthTone } from "./view";

export type Fact = { readonly id: string; readonly label: string; readonly value: string; readonly tone?: HealthTone };

/** The word with its mark, light blue when fine and red when not; the mark is decoration, the word carries the state. */
export function Toned({ tone, children }: { tone: HealthTone; children: string }) {
  return (
    <span className={styles.tone} data-tone={tone}>
      <span className={styles.mark} aria-hidden="true">{tone === "ok" ? "✓" : "!"}</span>
      {children}
    </span>
  );
}

/** Facts as flat rows under a thin line, the value on the right as in the list of parts; under the name on a phone, never cards. */
export function FactRows({ label, rows }: { label: string; rows: readonly Fact[] }) {
  return (
    <ListRows label={label}>
      {rows.map((row) => <ListRow key={row.id} name={row.label} status={<span className={styles.fact}>{row.tone ? <Toned tone={row.tone}>{row.value}</Toned> : row.value}</span>} />)}
    </ListRows>
  );
}
