// The text of the student's own works for the sheet on "Moji zadaci", read only for the task that is shown.
import { createApi } from "../../../../../../src/client/api.ts";
import { readOwnVersions, readTimeMachineVersion } from "../../../../../../src/client/time-machine.ts";
import { excerpt, paperBlocks, type PaperBlock } from "./paper-text";

type Call = ReturnType<typeof createApi>;
export type Paper = { readonly blocks: readonly PaperBlock[]; readonly short: boolean; readonly language: "hr" | "en" };
export type Cover = { readonly university: string | null; readonly faculty: string; readonly author: string | null };

/** Below this many characters the sheet shows the text from its top, not the place where it stopped. */
const SHORT = 420;

/** One visit of the page: the list of works is read once, each text and each title page once. A failed read shows no text. */
export function paperReader(call: Call = createApi()) {
  let works: ReturnType<typeof readWorks> | null = null;
  const papers = new Map<string, Promise<Paper | null>>();
  const covers = new Map<string, Promise<Cover | null>>();

  async function readWorks() {
    const read = await call("student-work.works.get", { params: undefined, query: undefined, body: undefined });
    return read.ok ? read.body.works : [];
  }

  async function text(assignmentId: string, from: "start" | "end"): Promise<Paper | null> {
    const own = (await (works ??= readWorks())).filter((work) => work.assignmentId === assignmentId);
    const work = own.length === 1 ? own[0]! : null;
    if (work === null || work.revision < 1 || (work.workKind ?? work.documentKind ?? "text") !== "text") return null;
    let read = await readTimeMachineVersion(work.workId, work.revision, call);
    if (read.kind === "notFound") {
      // A returned work is written on after its submission; until it is handed in again only the submitted text can be read.
      const versions = await readOwnVersions(work.workId, call);
      const submitted = versions.kind === "ready" ? versions.versions.find((version) => version.kind === "submission") : undefined;
      if (submitted !== undefined && submitted.revision !== work.revision) read = await readTimeMachineVersion(work.workId, submitted.revision, call);
    }
    if (read.kind !== "ready") return null;
    const all = paperBlocks(read.document);
    const short = all.reduce((sum, block) => sum + block.text.length, 0) < SHORT;
    return { blocks: excerpt(all, from), short, language: work.language };
  }

  async function cover(assignmentId: string): Promise<Cover | null> {
    const read = await call("student.assignment-title-page.get", { params: { assignmentId }, query: {}, body: undefined });
    if (!read.ok) return null;
    const { university, faculty, author } = read.body.titlePageValues;
    return { university, faculty, author };
  }

  const once = <T,>(kept: Map<string, Promise<T | null>>, key: string, read: () => Promise<T | null>) => {
    let found = kept.get(key);
    if (found === undefined) kept.set(key, found = read().catch(() => null));
    return found;
  };
  return {
    text: (assignmentId: string, from: "start" | "end") => once(papers, `${from}:${assignmentId}`, () => text(assignmentId, from)),
    cover: (assignmentId: string) => once(covers, assignmentId, () => cover(assignmentId)),
  };
}
export type PaperReader = ReturnType<typeof paperReader>;
