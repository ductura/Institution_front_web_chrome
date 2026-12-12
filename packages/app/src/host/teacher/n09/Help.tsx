import { Dialog } from "./Dialog";
import { SHORTCUTS, searchMessages as sm } from "./search.messages.hr";
import styles from "./Dialogs.module.css";

/** "Pomoć i prečaci": the shortcuts of the player, as the prototype lists them. */
export function Help({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title={sm.helpTitle} onClose={onClose}>
      <h3 className={styles.group}>{sm.helpKeys}</h3>
      <dl className={styles.rows}>
        {SHORTCUTS.map((s) => (
          <div key={s.label} className={styles.row}>
            <dt>{s.label}</dt>
            <dd className={styles.keys}>{s.keys.map((k) => <kbd key={k} className={styles.kbd}>{k}</kbd>)}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.text}>{sm.helpButtonNote}</p>
      <p className={styles.text}>{sm.helpNote}</p>
    </Dialog>
  );
}
