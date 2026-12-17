import styles from "./ListSkeleton.module.css";

/** One accessible status while the filters and list are loading. */
export function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" className={styles.list}>
      <span className={styles.label}>{label}</span>
      <div aria-hidden="true" className={styles.controls} />
      {[0, 1, 2].map(key => (
        <div key={key} aria-hidden="true" className={styles.row}>
          <span className={styles.date} />
          <span className={styles.lines}><span /><span /></span>
          <span className={styles.action} />
        </div>
      ))}
    </div>
  );
}
