// IDE-B6: the reader of a pasted HTML cell range (paste-tables.ts, with parse5) loads with the first use of a
// table, not with the editor. The browser's own parser is never an option for it.
import type { htmlCellRange } from "./paste-tables";

type Reader = typeof htmlCellRange;

let reader: Reader | null = null;
let pending: Promise<boolean> | null = null;
let failed = false;

export const tableReaderReady = (): boolean => reader !== null;
/** True while the last load failed; the next call tries again. */
export const tableReaderFailed = (): boolean => failed;
/** Null when the reader is not here or the HTML is not one rectangle of cells. */
export const readCellRange = (html: string): string[][] | null => reader?.(html) ?? null;

const fromChunk = (): Promise<Reader> => import("./paste-tables").then(({ htmlCellRange: read }) => read);

export function loadTableReader(load: () => Promise<Reader> = fromChunk): Promise<boolean> {
  if (reader) return Promise.resolve(true);
  pending ??= load().then((loaded) => {
    reader = loaded;
    failed = false;
    return true;
  }, () => {
    pending = null;
    failed = true;
    return false;
  });
  return pending;
}
