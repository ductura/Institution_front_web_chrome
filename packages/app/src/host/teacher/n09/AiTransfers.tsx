"use client";

import { useEffect, useState } from "react";
import { readAiTransfers, type AiTransfersResult } from "@/client/ai-transfers";
import { aiTransferMessages as m } from "./ai-transfers.messages.hr";
import { KindIcon } from "./KindIcon";

/** A change of the shown paragraph that the signed record marks as an AI transfer. */
export type TransferPlace = { aiTransferId: string; index: number };
export type AiTransfersView = { documentId: string; current: () => boolean; places: readonly TransferPlace[] };

// R-9: the record says where a transfer is; the server only says when it was recorded and which AI level held then.
export function AiTransfers({ documentId, current, places, onJump }: AiTransfersView & { onJump: (index: number) => void }) {
  const [read, setRead] = useState<AiTransfersResult | null>(null);
  useEffect(() => {
    let live = true;
    void readAiTransfers(documentId).then(result => { if (live && current()) setRead(result); });
    return () => { live = false; };
  }, [documentId, current]);
  return <section data-ai-transfers="">
    <h3 className="pod">{m.title}</h3>
    {read === null && <p className="nema" role="status">{m.loading}</p>}
    {read?.kind === "unavailable" && <p className="nema" role="status">{m.unavailable}</p>}
    <ul className="popis">
      {places.map(({ aiTransferId, index }) => {
        const found = read?.kind === "ready" ? read.transfers.get(aiTransferId) : undefined;
        return <li key={aiTransferId}>
          <button type="button" className="red" onClick={() => onJump(index)}>
            <span className="ik"><KindIcon name="paste" /></span>
            <b>{m.change(index)}</b>
            {found && <small>{m.recorded(found.transferredAt)}, {m.level(found.levelName)}</small>}
            {read?.kind === "ready" && !found && <small>{m.missing}</small>}
          </button>
        </li>;
      })}
    </ul>
  </section>;
}

/** One place per transfer: the first change of the paragraph that carries it. */
export function transferPlaces(changes: readonly { index: number; aiTransferId?: string }[]): TransferPlace[] {
  const first = new Map<string, number>();
  for (const { index, aiTransferId } of changes) {
    if (aiTransferId !== undefined && !first.has(aiTransferId)) first.set(aiTransferId, index);
  }
  return [...first].map(([aiTransferId, index]) => ({ aiTransferId, index }));
}
