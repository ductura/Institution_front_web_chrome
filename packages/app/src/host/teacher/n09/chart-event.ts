import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { chartEventMessages as m } from "./chart-event.messages.hr";

type Nodes = readonly DocumentNodeV3[];
export type ChartEvent = { title: string; detail: string; spoken: string };

/** V5 §2.7. The link names a table. It cannot say who drew the image or that its contents match the table. */
export function chartEvent(change: ReplayPlayerChange, before: Nodes | null, after: Nodes | null): ChartEvent | null {
  if (!before || !after || (change.source !== "editor" && change.source !== "unattributed")
    || change.suggestion || change.restore || change.studio
    || (change.kind !== "insert" && change.kind !== "replace") || change.blockIds.length !== 1) return null;
  const id = change.blockIds[0];
  const added = change.kind === "insert";
  if (!id || after.length !== before.length + (added ? 1 : 0)) return null;
  const at = after.findIndex(node => node.id === id);
  const image = at < 0 ? undefined : replayRichBlock(after[at]!);
  if (image?.type !== "image" || !image.chartSource || !image.attachmentSha256 || image.id !== id
    || after.some((node, i) => i !== at && node.id === id)) return null;

  // A step can add the image and only then assign its id. Compare the ends of the shown step.
  if (added) {
    if (before.some((node, i) => node.id !== after[i < at ? i : i + 1]?.id)) return null;
  } else {
    if (before.some((node, i) => node.id !== after[i]?.id)) return null;
    const previous = replayRichBlock(before[at]!);
    if (previous?.type !== "image" || !previous.attachmentSha256 || previous.attachmentSha256 === image.attachmentSha256) return null;
  }

  const title = added ? m.added : m.changed;
  const { tableId } = image.chartSource;
  const targets = after.filter(node => node.id === tableId);
  const available = targets.length === 1 && replayRichBlock(targets[0]!)?.type === "table";
  return { title, detail: available ? m.linked : m.unavailable, spoken: m.spoken(title) + (available ? "" : " " + m.unavailable) };
}
