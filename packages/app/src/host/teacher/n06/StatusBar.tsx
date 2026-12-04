import { countHr } from "../../../../../../src/lib/i18n/hr";
import styles from "./frame.module.css";
import { workFrameMessages as text } from "./messages.hr";

/**
 * PRIKAZ-RADA-WEB: the bottom bar of a work read only (state, version, words, sessions). The teacher's view and the
 * student's "Kako vidi nastavnik" draw the same bar (P-1 2.2); a part the page cannot read is left out.
 */
export default function StatusBar({ version, words = null, sessions = null }: {
  /** The submitted version, or null while the work is being written. */
  version: number | null; words?: number | null; sessions?: number | null;
}) {
  return (
    <p className={styles.status}>
      <span>{version === null ? text.stampLive : text.submittedAt}</span>
      {version !== null && <span>{text.statusVersion(version)}</span>}
      {words !== null && <span>{countHr(words, "riječ", "riječi", "riječi")}</span>}
      {sessions !== null && <span>{countHr(sessions, "sesija", "sesije", "sesija")}</span>}
      <span className={styles.right}>{text.readOnly}</span>
    </p>
  );
}
