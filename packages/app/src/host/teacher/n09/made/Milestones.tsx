import { useMemo } from "react";
import { LinkArrow } from "@ductura/ui";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { nodeText, replayBlocks } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { EventIcon } from "../../work-overview/EventIcon";
import { eventMessages } from "../event.messages.hr";
import { KindIcon } from "../KindIcon";
import { sessionAt, sessionDate, sessionDay, type SessionSpan } from "../model";
import type { SubmissionEvent, Submissions } from "../submissions";
import { milestones } from "./milestone-events";
import { madeMessages } from "./messages.hr";
import styles from "./Milestones.module.css";

const labels = {
  text: ["type", "Prvi tekst"],
  import: ["work", "Uvezen sadržaj"],
  suggestion: ["replace", "Prihvaćen prijedlog nastavnika"],
  first: ["check", "Prva predaja"],
  submission: ["check", "Predaja rada"],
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
      {items.map(({ kind, index, evidence }) => {
        const [icon, label] = labels[kind];
        const span = sessionAt(spans, index);
        const level = evidence && eventMessages.level(evidence);
        return (
          <li key={kind}>
            <button type="button" data-moment={kind} aria-description={level} onClick={(event) => onOpen(event.currentTarget, index)}>
              {kind === "import" ? <EventIcon kind="import" /> : <KindIcon name={icon} />}
              <strong>{label}{evidence && <span aria-hidden="true" title={level}> ({messagesHr.summary.evidenceKinds[evidence]})</span>}</strong>
              <span title={span ? sessionDate(span.startedAt) : undefined}>{span ? `${sessionDay(span.startedAt)}, ${madeMessages.session(span.number).toLowerCase()}` : `Promjena ${index}`}</span>
              <em aria-hidden="true">Otvori<LinkArrow /></em>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
