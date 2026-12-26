import { useMemo } from "react";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { nodeText, replayBlocks } from "@/components/replay/replay-view";
import { KindIcon } from "../KindIcon";
import { sessionAt, sessionDate, type SessionSpan } from "../model";
import type { SubmissionEvent, Submissions } from "../submissions";
import { milestones } from "./milestone-events";
import { madeMessages } from "./messages.hr";
import styles from "./Milestones.module.css";

const labels = {
  text: ["replace", "Prvi tekst"],
  import: ["work", "Uvezen sadržaj"],
  suggestion: ["suggestion", "Prihvaćen prijedlog nastavnika"],
  first: ["send", "Prva predaja"],
  submission: ["send", "Predaja rada"],
} as const;

export function Milestones({ player, spans, texts, sent, submissions, onOpen }: {
  player: Extract<ReplayPlayer, { ok: true }>;
  spans: readonly SessionSpan[];
  texts: ReadonlyMap<number, { inserted: string }>;
  sent: Submissions;
  submissions: readonly SubmissionEvent[];
  onOpen: (from: HTMLElement, change: number) => void;
}) {
  const items = useMemo(() => {
    const start = replayBlocks(player.documentAt(0));
    return milestones(player.entries, texts, sent, submissions, start !== null && start.every((node) => !nodeText(node).trim()));
  }, [player, texts, sent, submissions]);
  if (!items.length) return null;
  return (
    <ol className={styles.strip} aria-label="Ključni trenuci rada">
      {items.map(({ kind, index }) => {
        const [icon, label] = labels[kind];
        const span = sessionAt(spans, index);
        return (
          <li key={kind}>
            <button type="button" data-moment={kind} onClick={(event) => onOpen(event.currentTarget, index)}>
              <KindIcon name={icon} />
              <strong>{label}</strong>
              <span>{span ? `${madeMessages.session(span.number)}, ${sessionDate(span.startedAt)}` : `Promjena ${index}`}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
