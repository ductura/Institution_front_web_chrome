// R-205: which single paragraphs of a work were put back from an earlier version, as the server recorded them
// (work.paragraph-restores.get). The mark accompanies the signed record and never decides whether it can be played.
import { browserTransport, createApi } from "./api";

/** One paragraph put back: the revision its own segment made, and the saved version it came from. */
export type ParagraphRestoreMark = { revision: number; restoredFromRevision: number; blockId: string };

/** The record waits this long for the marks and is then shown without them. */
export const PARAGRAPH_RESTORES_TIMEOUT_MS = 5_000;

type Marks = Readonly<Record<string, unknown>>;
type Asked = { segments: readonly string[]; restores?: Marks; suggestions?: Marks };

/**
 * A text put back ends its segment as `unattributed`, like an undo or a redo. A record without such a segment, or where
 * each already is a whole version put back or an accepted suggestion, has nothing to ask about.
 */
const mayHold = ({ segments, restores, suggestions }: Asked) => segments.filter((text) => {
  const { events } = JSON.parse(text) as { events: readonly { source: string }[] };
  return events.at(-1)?.source === "unattributed";
}).length > Object.keys({ ...restores, ...suggestions }).length;

/** The marks by the hash of their segment; empty when there are none or they could not be read. */
export async function readParagraphRestores(
  documentId: string, record: Asked, current: () => boolean, fetchImpl: typeof browserTransport,
): Promise<Record<string, ParagraphRestoreMark>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!current() || !mayHold(record)) return {};
    const api = createApi({ fetchImpl: (input, init) => fetchImpl(input, { ...init, signal: controller.signal }) });
    const read = await Promise.race([
      api("work.paragraph-restores.get", { params: { documentId }, query: undefined, body: undefined }),
      new Promise<null>((resolve) => { timer = setTimeout(() => { controller.abort(); resolve(null); }, PARAGRAPH_RESTORES_TIMEOUT_MS); }),
    ]);
    if (!read?.ok || !current()) return {};
    return Object.fromEntries(read.body.restores.map(({ segmentHash, revision, restoredFromRevision, blockId }) =>
      [segmentHash, { revision, restoredFromRevision, blockId }]));
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}
