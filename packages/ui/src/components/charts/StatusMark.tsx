import styles from "./Charts.module.css";

/** How a part of the system reads at a glance: it works, it is broken, or nothing is known about it. */
export type Status = "ok" | "down" | "unknown";

export type StatusMarkProps = {
  status: Status;
};

/**
 * The small sign beside the state of a connection or a part of the system (OP-PLOCICE-STANJA): a tick, a cross
 * or a dash in a ring. It is decoration only, so the state always stands beside it in words.
 */
export function StatusMark({ status }: StatusMarkProps) {
  return (
    <svg className={styles.statusMark} data-status={status} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="7" />
      {status === "ok" && <path d="M4.6 8.3l2.3 2.3 4.5-4.9" />}
      {status === "down" && <path d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" />}
      {status === "unknown" && <path d="M4.8 8h6.4" />}
    </svg>
  );
}
