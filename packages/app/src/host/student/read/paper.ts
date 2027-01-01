// The text of the student's own works for the sheet on "Moji zadaci", read only for the task that is shown.
import { createApi } from "../../../../../../src/client/api.ts";
import { readOwnVersions, readTimeMachineVersion } from "../../../../../../src/client/time-machine.ts";
import { excerpt, paperBlocks, type PaperBlock } from "./paper-text";

type Call = ReturnType<typeof createApi>;
export type Paper = { readonly blocks: readonly PaperBlock[]; readonly short: boolean; readonly document?: string; readonly language: "hr" | "en" };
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
    if (!read.ok) throw new Error("Works unavailable");
    return read.body.works;
  }

  function currentWorks() {
    return works ??= readWorks().catch(error => { works = null; throw error; });
  }

  async function text(assignmentId: string, from: "start" | "end" | "all"): Promise<Paper | null> {
    const own = (await currentWorks()).filter((work) => work.assignmentId === assignmentId);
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
    return { ...(from === "all" ? { document: read.document } : {}), blocks: from === "all" ? all : excerpt(all, from), short, language: work.language };
  }

  async function cover(assignmentId: string): Promise<Cover | null> {
    const read = await call("student.assignment-title-page.get", { params: { assignmentId }, query: {}, body: undefined });
    if (!read.ok) return null;
    const { university, faculty, author } = read.body.titlePageValues;
    return { university, faculty, author };
  }

  const once = <T,>(kept: Map<string, Promise<T | null>>, key: string, read: () => Promise<T | null>) => {
    let found = kept.get(key);
    if (found === undefined) {
      found = read().catch(() => null).then(value => {
        if (value === null) kept.delete(key);
        return value;
      });
      kept.set(key, found);
    }
    return found;
  };
  return {
    async comments(assignmentId: string) {
      const own = (await currentWorks()).filter(work => work.assignmentId === assignmentId);
      if (own.length !== 1) return null;
      const { listComments } = await import("../../../../../../src/client/comments.ts");
      const result = await listComments(own[0]!.workId);
      if (result.kind !== "ok") return null;
      return result.threads;
    },
    text: (assignmentId: string, from: "start" | "end" | "all") => once(papers, `${from}:${assignmentId}`, () => text(assignmentId, from)),
    cover: (assignmentId: string) => once(covers, assignmentId, () => cover(assignmentId)),
  };
}
type Reader = ReturnType<typeof paperReader>;
export type PaperReader = Pick<Reader, "text" | "cover"> & Partial<Pick<Reader, "comments">>;
