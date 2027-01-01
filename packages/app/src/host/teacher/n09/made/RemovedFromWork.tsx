import { useContext, useMemo, useState } from "react";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { atomLabel, replayBlocks, replayRichBlock, replaySources } from "@/components/replay/replay-view";
import { FIELD_LABELS } from "@/domain/document/fields";
import { StepAccess } from "../StepExplanation";
import { eventMessages } from "../event.messages.hr";
import { madeMessages as m } from "./messages.hr";
import { removedAcrossWork } from "./removed-work";
import styles from "./RemovedFromWork.module.css";
import { evidenceOf } from "../evidence";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Props = {
  record: Player;
  shownOf: (index: number) => number;
  onOpen: (button: HTMLButtonElement, index: number) => void;
};

// Read the surrounding atoms and sources from the same verified side as the
// text. Never resolve a reference against the final version of the work.
function read(record: Player) {
  const { complete, rows } = removedAcrossWork(record);
  const levels = new Map(record.entries.flatMap(e => e.entry === "change" ? [[e.change.index, evidenceOf(e.change)] as const] : []));
  let previous = -1;
  let blocks = new Map<string, NonNullable<ReturnType<typeof replayBlocks>>[number]>();
  let sources: readonly unknown[] = [];
  const items = rows.flatMap(({ id, index }) => {
    if (previous !== index) {
      previous = index;
      const before = record.documentBefore(index);
      blocks = new Map((replayBlocks(before) ?? []).map(node => [node.id, node]));
      sources = replaySources(before);
    }
    const node = blocks.get(id);
    if (!node) return [];
    const rich = replayRichBlock(node);
    const content = node.children.map((child, i) => {
      const original = rich?.type === "paragraph" ? rich.children[i] : null;
      if (original?.type === "inlineFormula") return <code key={i}>{original.tex}</code>;
      if (original?.type === "field") return <span key={i}>{FIELD_LABELS[original.field]}</span>;
      return child.type === "text" ? child.text : <span key={i}>{atomLabel(child, sources)}</span>;
    });
    return [{ id, index, level: levels.get(index), content }];
  });
  return { complete, items };
}

export function RemovedFromWork({ record, shownOf, onOpen }: Props) {
  const access = useContext(StepAccess);
  const [opened, setOpened] = useState<{ record: Player; access: NonNullable<typeof access> } | null>(null);
  const allowed = !!access?.current();
  const same = allowed && !!access && opened?.record === record && opened.access.current === access.current &&
    opened.access.documentId === access.documentId && opened.access.own === access.own;
  const result = useMemo(() => same ? read(record) : null, [same, record]);
  if (!access || !allowed || !record.total) return null;
  return <details className={styles.removals} open={!!result}
    onToggle={event => setOpened(event.currentTarget.open && access.current() ? { record, access } : null)}>
    <summary>{m.allRemoved}</summary>
    {result && <>
      {!result.complete && <p role="status">{m.removalGaps}</p>}
      {result.items.length === 0 ? <p>{m.noParagraphs}</p> : <>
        <p>{m.allRemovalScope}</p>
        <ol>{result.items.map(({ id, index, level, content }) => {
          const shown = shownOf(index);
          return <li key={index + "/" + id}>
            <p className={styles.content}>{content}</p>
            {level && <p>{eventMessages.level(level)}</p>}
            <button type="button" className="btn secondary" onClick={event => {
              if (access.current()) onOpen(event.currentTarget, shown);
              else setOpened(null);
            }}>{m.openRemoval(shown)}</button>
          </li>;
        })}</ol>
      </>}
    </>}
  </details>;
}
