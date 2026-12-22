"use client";

import { Button } from "@ductura/ui";
import { useState } from "react";

import type { TeachingTeamPort, TeachingTeamView } from "../../../../../../src/client/teaching-team";
import { planAutoSplit } from "./auto-split";
import { teachingTeamHr as text } from "./messages.hr";
import styles from "./TeachingTeam.module.css";

type HolderView = Extract<TeachingTeamView, { role: "holder" }>;
type Save = (action: () => ReturnType<TeachingTeamPort["saveGroup"]>, success: string) => Promise<void>;

/**
 * NTE-KLG-3 "Podijeli automatski": a proposal for the students in no group, shown first and sent only after a confirmation,
 * one complete membership per group through the existing replace (the groups' assistants stay as they are). It stops at the
 * first group the server refuses; the view is read again afterwards, so what stays undone is visible, not claimed.
 */
export default function AutoSplit({ view, port, save, busy }: { view: HolderView; port: TeachingTeamPort; save: Save; busy: boolean }) {
  const [shown, setShown] = useState(false);
  const plan = planAutoSplit(view.groups, view.students);
  const ungrouped = view.students.filter((row) => row.groupId === null).length;
  if (view.groups.length === 0 || ungrouped === 0) return <p>{view.groups.length === 0 ? text.splitNoGroups : text.splitNobody}</p>;
  const names = new Map(view.students.map((row) => [row.id, row.name]));
  async function apply() {
    setShown(false);
    await save(async () => {
      for (const { groupId, studentIds } of plan.groups) {
        const assistantIds = view.groups.find((group) => group.id === groupId)?.assistantIds ?? [];
        const result = await port.saveGroup(groupId, assistantIds, studentIds);
        if (result.kind !== "saved") return result;
      }
      return { kind: "saved" } as const;
    }, text.splitDone);
  }
  return (
    <div className={styles.editor}>
      <Button type="button" tone="quiet" disabled={busy || plan.groups.length === 0} aria-expanded={shown}
        onClick={() => setShown(!shown)}>{text.splitOpen(ungrouped)}</Button>
      {plan.groups.length === 0 && <p>{text.splitFull}</p>}
      {shown && plan.groups.length > 0 && <>
        <ul aria-label={text.splitProposal}>
          {plan.groups.map(({ groupId, name, added }) => (
            <li key={groupId}>{text.splitLine(name, added.length, added.map((id) => names.get(id) ?? "").join(", "))}</li>
          ))}
        </ul>
        {plan.left.length > 0 && <p role="status">{text.splitLeft(plan.left.length)}</p>}
        <p>{text.splitHint}</p>
        <div className={styles.actions}>
          <Button type="button" disabled={busy} onClick={() => void apply()}>{text.splitConfirm}</Button>
          <Button type="button" tone="quiet" disabled={busy} onClick={() => setShown(false)}>{text.splitCancel}</Button>
        </div>
      </>}
    </div>
  );
}
