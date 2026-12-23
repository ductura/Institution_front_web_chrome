"use client";

// ED-PARITET-STUDENT 2.7: the sample's "Prečaci" (public/ogledni-rad/app.js l.54): the keys in bold, what they do next to
// them. Ours lists every shortcut in its groups, as rows between thin lines.
import { spokenKeys, visibleGroups, type ShortcutListGroup } from "@ductura/ui";
import { useId } from "react";

import { OglModal } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { shortcutsHostHr as t } from "./messages.hr";
import styles from "./ShortcutsWindow.module.css";

export function ShortcutsWindow({ groups, onClose }: { groups: readonly ShortcutListGroup[]; onClose: () => void }) {
  const id = useId();
  const shown = visibleGroups(groups);
  return (
    <OglModal title={t.open} onClose={onClose}>
      {/* The window scrolls with the arrow keys only when something in it can take the focus. */}
      <div role="region" aria-label={t.list} tabIndex={0} className={styles.list}>
        {shown.length === 0 ? <p className={styles.empty}>{t.none}</p> : shown.map((group) => (
          <section key={group.id} aria-labelledby={`${id}-${group.id}`}>
            <h3 id={`${id}-${group.id}`} className={styles.group}>{group.title}</h3>
            <ul className={styles.rows}>
              {group.items.map((item) => (
                <li key={item.id} className={styles.row}>
                  <kbd aria-hidden="true" title={item.keys.includes("⌘") ? spokenKeys(item.keys) : undefined}>{item.keys}</kbd>
                  <span className={styles.spoken}>{spokenKeys(item.keys)}</span>
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </OglModal>
  );
}
