import type { CommentKind, CommentThread, ThreadComment } from "@/client/comments";
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";

import { teacherCommentsMessages as t } from "./messages.hr";

/** Older lists can name a required change or supply a proposal without a category. */
export function threadKind(thread: CommentThread): CommentKind | null {
  return thread.kind ?? (thread.mandatory ? "must" : thread.suggestion ? "sugg" : null);
}

const QUOTE_MAX = 40;

/** Thread heading: „Komentar uz „Ovaj odnos dodatno slabi…””; a long quote is cut with an ellipsis. */
export function threadTitle(quote: string | null): string {
  if (quote === null || quote.trim() === "") return t.title;
  const flat = quote.replace(/\s+/g, " ").trim();
  const short = flat.length > QUOTE_MAX ? `${flat.slice(0, QUOTE_MAX).trimEnd()}…` : flat;
  return t.threadTitle.replace("{quote}", short);
}

/** „uz verziju V3” for a thread written on revision 3; null for a thread without a revision (INT-15). */
export function revisionLabel(revision: number | null): string | null {
  return revision === null ? null : t.revision.replace("{n}", String(revision));
}

/** The server keeps the time only to a window of 5 minutes (privacy), so it is never shown as exact. */
export function aboutTime(dateTime: string): string {
  return dateTime.replace(/ u (?=\d{1,2}:\d{2})/, " oko ");
}

/** Entry author line: „Vi, 3. 11. 2026. oko 9:15” (own entries are „Vi”, never a name). */
export function entryWho(comment: Pick<ThreadComment, "isOwn" | "role" | "createdWindow">, stamp: Stamp = DEFAULT_STAMP): string {
  const who = comment.isOwn ? t.own : comment.role === "teacher" ? t.teacher : t.student;
  return `${who}, ${aboutTime(stamp.dateTime(comment.createdWindow))}`;
}
