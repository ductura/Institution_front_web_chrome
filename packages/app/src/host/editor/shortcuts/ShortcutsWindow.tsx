"use client";

// ED-PARITET-STUDENT 2.7: the sample's "Prečaci" (public/ogledni-rad/app.js l.54): the keys in bold, what they do next to
// them. Ours lists every shortcut in its groups, as rows between thin lines.
import { searchMatcher, spokenKeys, TextField, visibleGroups, type ShortcutListGroup } from "@ductura/ui";
import { useId, useState } from "react";

import { OglModal } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { shortcutsHostHr as t } from "./messages.hr";
import styles from "./ShortcutsWindow.module.css";

export function ShortcutsWindow({ groups, onClose }: { groups: readonly ShortcutListGroup[]; onClose: () => void }) {
  const id = useId();
  const [query, setQuery] = useState("");
  // ED-POB-04: by what a shortcut does, by its keys as written or as spoken ("control"), or by its group.
  const match = searchMatcher(query);
  const shown = visibleGroups(groups)
    .map((group) => ({ ...group, items: group.items.filter((item) => match(`${group.title} ${item.label} ${item.keys} ${spokenKeys(item.keys)}`)) }))
    .filter((group) => group.items.length > 0);
  return (
    <OglModal title={t.open} onClose={onClose}>
      <TextField className={styles.search} type="search" label={t.search} value={query} autoComplete="off" spellCheck={false}
        onChange={(event) => setQuery(event.target.value)} />
      {/* The window scrolls with the arrow keys only when something in it can take the focus. */}
      <div role="region" aria-label={t.list} tabIndex={0} className={styles.list}>
        {shown.length === 0 ? <p className={styles.empty} role="status">{query.trim() ? t.noMatch : t.none}</p> : shown.map((group) => (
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
