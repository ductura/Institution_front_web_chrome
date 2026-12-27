import { withinHoldLimit } from "@/client/logout-hold";

import { deviceLacksText, type DocumentSnapshot } from "./document-saver";

/**
 * What the open sheet holds beside the device's journal, asked before a submission. "kept": the journal has every word;
 * "saved": it has them now, after one more save; "unkept": only the sheet has the last words; "unknown": this tab does not
 * write the work, so another one may hold more.
 */
export type SheetText = "kept" | "saved" | "unkept" | "unknown";

export async function keepSheetText({ writes, dirty, snapshot, save, limitMs }: {
  readonly writes: () => boolean;
  /** A change waits for its save and no candidate was proposed for it yet. */
  readonly dirty: () => boolean;
  readonly snapshot: () => DocumentSnapshot | null;
  /** Proposes what the sheet holds now, also after a failed save, and resolves once it was written or refused. */
  readonly save: () => Promise<void>;
  readonly limitMs?: number;
}): Promise<SheetText> {
  const lacks = () => {
    const now = snapshot();
    return now === null || dirty() || deviceLacksText(now);
  };
  if (!writes() || snapshot() === null) return "unknown";
  if (!lacks()) return "kept";
  await withinHoldLimit(save, undefined, limitMs);
  return lacks() ? "unkept" : "saved";
}
