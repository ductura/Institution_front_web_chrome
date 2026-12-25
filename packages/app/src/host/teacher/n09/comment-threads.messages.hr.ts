import type { CommentRole, ThreadState } from "@/client/comments";

export const commentThreadMessages = {
  title: "Komentari",
  by: { teacher: "Komentar nastavnika", student: "Komentar studenta" } satisfies Record<CommentRole, string>,
  reply: { teacher: "Nastavnik", student: "Student" } satisfies Record<CommentRole, string>,
  state: { open: "Otvoren", answered: "Odgovoren", resolved: "Riješen" } satisfies Record<ThreadState, string>,
  deleted: "Komentar je obrisan.",
  general: "Uz cijeli rad",
  unplaced: "Mjesto u zapisu nije poznato.",
  unchanged: "Odlomak poslije komentara nije mijenjan.",
  same: "Odlomak je poslije komentara mijenjan, ali je tekst sada isti.",
  gone: "Odlomak više nije u radu.",
  compare: "Odlomak prije i poslije dorade",
  before: "Prije dorade",
  after: "Poslije dorade",
  /** The two buttons of a comment, told apart for who does not see which row they are in. */
  goBefore: "Pokaži rad kad je komentar napisan",
  goAfter: "Pokaži zadnju promjenu odlomka",
  of: (action: string, n: number): string => `${action}, komentar ${n}`,
  loadError: "Komentari trenutačno nisu dostupni.",
} as const;
