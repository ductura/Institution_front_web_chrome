import { returnStatus } from "../../../../../../../src/client/return-for-revision.ts";
import type { RevisionRequest } from "../../../../../../../src/client/revision-requests.ts";
import { sendRevisionStatus } from "../../../../../../../src/client/revision-send.ts";
import type { MyChangesRead } from "../../comments/my-changes.tsx";

/** What the review cards decide from the revision requests the server listed. */
export type RoundView =
  | { kind: "none" }
  /** Nothing waits on the student; the round number is the highest request. */
  | { kind: "student-turn"; round: number; open: number }
  /** The student sent a version; the teacher is to review it. */
  | { kind: "teacher-turn"; round: number; waiting: number };

const live = (request: RevisionRequest) => request.state !== "withdrawn";

/** Round N = the highest request number still alive; waiting = states that ask someone to act. */
export function roundOf(requests: readonly RevisionRequest[]): RoundView {
  const alive = requests.filter(live);
  if (alive.length === 0) return { kind: "none" };
  const round = Math.max(...alive.map((request) => request.number));
  const responded = alive.filter((request) => request.state === "responded").length;
  const open = alive.filter((request) => request.state === "open" || request.state === "reopened").length;
  if (responded > 0) return { kind: "teacher-turn", round, waiting: responded };
  return open > 0 ? { kind: "student-turn", round, open } : { kind: "none" };
}

/** The line of the notice "Runda N čeka Vaš pregled." — only for the teacher, only when a version waits. */
export function roundNotice(view: RoundView, role: "student" | "teacher", template: string): string | null {
  return role === "teacher" && view.kind === "teacher-turn" ? template.replace("{n}", String(view.round)) : null;
}

/** What the comparison row says under its title, from one read of the last two sent versions. */
export type ChangesLine =
  | { kind: "loading" | "none-sent" | "one-sent" | "forbidden" | "unavailable" }
  | { kind: "count"; n: number };

/** The number of changed blocks between the last two sent versions; a refusal is never shown as "no changes". */
export function changesLine(read: MyChangesRead | null): ChangesLine {
  if (read === null) return { kind: "loading" };
  if (read.kind === "forbidden") return { kind: "forbidden" };
  if (read.kind !== "ready") return { kind: "unavailable" };
  const { fromRevision, toRevision, blocks } = read.snapshot;
  if (toRevision === null) return { kind: "none-sent" };
  if (fromRevision === null) return { kind: "one-sent" };
  return { kind: "count", n: blocks.filter((block) => block.change !== "unchanged").length };
}

/** Croatian plural of "izmjena": 1 izmjena, 2-4 izmjene, 5-20 izmjena, 21 izmjena. */
export function changesText(n: number): string {
  const last = n % 10, tens = n % 100;
  if (n === 0) return "Nema izmjena";
  return `${n} ${last === 1 && tens !== 11 ? "izmjena" : last >= 2 && last <= 4 && (tens < 12 || tens > 14) ? "izmjene" : "izmjena"}`;
}

/** Port of the two actions the contract extract does not carry yet; `null` means unavailable. */
export type RevisionPort = {
  send: ((body: { action: "send"; documentId: string; message: string }) => Promise<number | null>) | null;
  returnForRevision: ((body: { action: "return"; expectedSubmissionId: string; documentId: string; instruction: string; dueAt: string | null }) => Promise<number | null>) | null;
};

/**
 * Live port: "Vrati na doradu" is `work.return-for-revision.post` (WEB-2155B). The deadline is optional here, as on
 * the work page. ED-43: "Pošalji doradu" is `collaboration.revision-send.post` (SRV vlak #807).
 */
export const LIVE_PORT: RevisionPort = {
  send: ({ documentId, message }) => sendRevisionStatus(documentId, message),
  returnForRevision: ({ documentId, instruction, dueAt, expectedSubmissionId }) => returnStatus(documentId, instruction, dueAt, expectedSubmissionId),
};
