import { Skeleton } from "@ductura/ui";

import styles from "./EditorOpening.module.css";
import frame from "./EditorPage.module.css";

/**
 * IDE-B8: the outline of the editor while the session is still being read, before the workspace's own frame can
 * stand. It reads nothing and claims nothing about the work.
 */
export function EditorOpening({ label }: { label: string }) {
  return (
    <main id="sadrzaj" tabIndex={-1} className={styles.screen}>
      <div aria-hidden="true" className={styles.bar} />
      <div className={frame.sheet}>
        <Skeleton label={label} lines={6} />
      </div>
    </main>
  );
}
