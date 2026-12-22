"use client";

import { SegmentedControl } from "@ductura/ui";

import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";
import { activeSpaceMessages as m } from "./messages.hr";
import styles from "./SpaceSwitch.module.css";

/**
 * ARH-B3: the switch of the active space in the account menu, shown only to a person with more
 * than one space. Drawn as the "Okvir" row next to it, so the menu has one kind of switch.
 */
export function SpaceSwitch({ spaces, space, names, onChoose }: {
  spaces: readonly ShellRole[];
  space: ShellRole | null;
  names: Record<ShellRole, string>;
  onChoose: (space: ShellRole) => void;
}) {
  if (spaces.length < 2) return null;
  return (
    <div className={styles.row} data-space-switch="">
      <span className={styles.label} aria-hidden="true">{m.label}</span>
      <SegmentedControl slide label={m.group} value={space}
        options={spaces.map((one) => ({ value: one, label: names[one] }))}
        onChange={(value) => {
          const next = spaces.find((one) => one === value);
          if (next !== undefined && next !== space) onChoose(next);
        }} />
    </div>
  );
}
