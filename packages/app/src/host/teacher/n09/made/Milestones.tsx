import type { JcsJsonValue } from "@/domain/forensics/jcs";
import { useMemo, useState } from "react";
import { LinkArrow, SegmentedControl } from "@ductura/ui";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { nodeText, replayBlocks } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { EventIcon } from "../../work-overview/EventIcon";
import { eventMessages } from "../event.messages.hr";
import { KindIcon } from "../KindIcon";
import { sessionAt, sessionDate, sessionDay, type SessionSpan } from "../model";
import type { SubmissionEvent, Submissions } from "../submissions";
import { byKind, milestones } from "./milestone-events";
import { madeMessages } from "./messages.hr";
import styles from "./Milestones.module.css";

const labels = {
  text: ["type", "Prvi tekst"],
  edit: ["replace", madeMessages.majorEdit],
  citation: ["bookmark", "Prvi navod"],
  import: ["work", "Uvezen sadržaj"],
  suggestion: ["replace", "Prihvaćen prijedlog nastavnika"],
  return: ["replace", "Ponovna izmjena odlomka"],
  first: ["check", "Prva predaja"],
  submission: ["check", "Predaja rada"],
} as const;

// Read the actual block types: replayBlocks projects tables and images onto empty paragraphs.
function twoParagraphs(doc: JcsJsonValue, a: string, b: string) {
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || !Array.isArray(doc.content)) return false;
  const found = new Set<string>();
  for (const block of doc.content) {
    if (!block || typeof block !== "object" || Array.isArray(block)) continue;
    const { attrs } = block;
    if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) continue;
    const id = attrs.nodeId;
    if (id !== a && id !== b) continue;
    if (block.type !== "paragraph" || found.has(id)) return false;
    found.add(id);
  }
  return found.size === 2;
}

export function Milestones({ player, spans, texts, sent, submissions, sources, onOpen }: {
  player: Extract<ReplayPlayer, { ok: true }>;
  spans: readonly SessionSpan[];
  texts: ReadonlyMap<number, { inserted: string }>;
  sent: Submissions;
  submissions: readonly SubmissionEvent[];
  sources?: Parameters<typeof milestones>[6];
  onOpen: (from: HTMLElement, change: number) => void;
}) {
  const items = useMemo(() => {
    const start = replayBlocks(player.documentAt(0));
    return milestones(player.entries, texts, sent, submissions, start !== null && start.every((node) => !nodeText(node).trim()),
      (index, a, b) => twoParagraphs(player.documentAt(index), a, b), sources);
  }, [player, texts, sent, submissions, sources]);
  const [order, setOrder] = useState<"kind" | "time">("kind");
  if (!items.length) return null;
  const list = (
    <ol className={styles.strip} aria-label="Ključni trenuci rada">
      {(order === "kind" ? byKind(items) : items).map(({ kind, index, evidence }) => {
        const [icon, label] = labels[kind];
        const span = sessionAt(spans, index);
        // A submission is not a change, so it carries no evidence level.
        const change = kind !== "return" && kind !== "first" && kind !== "submission";
        const level = kind === "return" ? "Izvedeno iz redoslijeda izmjena dvaju odlomaka." : change ? eventMessages.level(evidence) : undefined;
        const mark = kind === "return" ? "izvedeno" : change && (typeof evidence === "object" ? "više razina dokaza" : evidence ? messagesHr.summary.evidenceKinds[evidence] : "razina dokaza nije zabilježena");
        return (
          <li key={kind}>
            <button type="button" data-moment={kind} aria-description={level} onClick={(event) => onOpen(event.currentTarget, index)}>
              {kind === "import" ? <EventIcon kind="import" /> : <KindIcon name={icon} />}
              <strong>{label}{mark && <span aria-hidden="true" title={level}> ({mark})</span>}</strong>
              <span title={span ? sessionDate(span.startedAt) : undefined}>{span ? `${sessionDay(span.startedAt)}, ${madeMessages.session(span.number).toLowerCase()}` : `Promjena ${index}`}</span>
              <em aria-hidden="true">Otvori<LinkArrow /></em>
            </button>
          </li>
        );
      })}
    </ol>
  );
  if (items.length < 2) return list;
  return (
    <div>
      <div className={styles.order}>
        <p>{madeMessages.momentsSorted(order)}</p>
        <SegmentedControl label={madeMessages.momentOrder} value={order} onChange={(value) => setOrder(value === "time" ? "time" : "kind")}
          options={[{ value: "kind", label: madeMessages.momentsByKind }, { value: "time", label: madeMessages.momentsByTime }]} />
      </div>
      {list}
    </div>
  );
}
