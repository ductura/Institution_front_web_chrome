import { useMemo, useState } from "react";
import { nodeText, replayBlocks, replayRichBlock } from "@/components/replay/replay-view";
import { eventMessages } from "../event.messages.hr";
import type { Histories } from "../video";
import type { SessionPanelProps } from "./SessionPanel";
import { madeMessages as m } from "./messages.hr";
import { rowEvidence } from "./session-panel";

type Candidate = { index: number; id: string; text: string };
export function candidates(histories: Histories, first: number, last: number) {
  const found: Candidate[] = [];
  for (const [id, entries] of histories) for (const e of entries) {
    if (e.entry === "change" && e.index >= first && e.index <= last && e.after === null && e.before?.trim()) {
      found.push({ index: e.index, id, text: e.before });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

type Read = (index: number) => ReturnType<typeof replayBlocks>;
export function confirmed(items: Candidate[], before: Read, after: Read) {
  const result: Candidate[] = [];
  let previous = -1;
  let texts = new Map<string, string>();
  for (const item of items) {
    if (previous !== item.index) {
      previous = item.index;
      texts = new Map();
      const left = before(previous), right = after(previous);
      if (!left || !right) continue;
      const present = new Set(right.map(node => node.id));
      for (const node of left) {
        if ((replayRichBlock(node) ?? node).type === "paragraph" && !present.has(node.id)) texts.set(node.id, nodeText(node));
      }
    }
    if (texts.get(item.id) === item.text) result.push(item);
  }
  return result;
}

export function RemovedParagraphs({ changes, histories, player, first, last, onOpen }:
  Pick<SessionPanelProps, "changes" | "histories" | "player" | "onOpen"> & { first: number; last: number }) {
  const [open, setOpen] = useState(false);
  const items = useMemo(() => candidates(histories, first, last), [histories, first, last]);
  const rows = useMemo(() => open ? confirmed(items, i => replayBlocks(player.documentBefore(i)), i => replayBlocks(player.documentAt(i))) : [], [open, player, items]);
  if (!items.length) return null;
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{m.removedParagraphs}</summary>
    {open && (rows.length === 0 ? <p>{m.noParagraphs}</p> : <>
      <p>{m.removalScope}</p>
      <ol>{rows.map(({ id, index, text }) => {
        const evidence = rowEvidence(changes, { first: index, last: index });
        return <li key={index + "/" + id}>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</p>
        {evidence && <p>{eventMessages.level(evidence)}</p>}
        <button type="button" className="btn secondary" onClick={event => onOpen(event.currentTarget, index)}>{m.openRemoval(index)}</button>
      </li>;
      })}</ol>
    </>)}
  </details>;
}
