import { createContext } from "react";
import { readChapterTargets } from "./assignment-rules";
import type { ChapterTargets } from "./chapter-length";

type Read = (id: string) => Promise<ChapterTargets>;
export const ChapterReads = createContext<Read>(readChapterTargets);

// One reader per open editor. Panels share only an overlapping request for
// that assignment. Reopening a panel after either outcome reads fresh data.
export function chapterReadsFor(assignmentId: string, read: Read = readChapterTargets): Read {
  let pending: Promise<ChapterTargets> | null = null;
  return (id) => {
    if (id !== assignmentId) return read(id);
    pending ??= read(id).finally(() => { pending = null; });
    return pending;
  };
}
