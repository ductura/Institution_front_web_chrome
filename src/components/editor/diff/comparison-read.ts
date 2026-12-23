type Version = {
  kind: "checkpoint" | "submission";
  revision: number;
  /** Null for a submission while names are hidden from the teacher. */
  savedMinute: string | null;
};

type Block = { kind: "paragraph" | "bulletItem" | "quote" | "heading"; level?: number; change: "unchanged" | "removed" | "added"; text: string };
/** The server's comparison of two submitted revisions: its blocks of text, each unchanged, removed or added. */
export type Comparison = { from: number; to: number; blocks: readonly Block[] };

type Result<T> = { ok: true; body: T } | { ok: false; status: number };
type VersionsPage = { versions: readonly Version[]; nextBeforeRevision: number | null };

/** The createApi operations this view needs, with the shapes of the generated contract. */
export interface ComparisonApi {
  (id: "work.versions.get" | "work.versions-second.get", input: {
    params: { documentId: string }; query: undefined; body: undefined;
  }): Promise<Result<VersionsPage>>;
  (id: "work.compare.get", input: {
    params: { documentId: string }; query: { from: string; to: string }; body: undefined;
  }): Promise<Result<Comparison>>;
}

const words = (text: string) => text.split(/\s+/).filter((word) => word !== "").length;
/** The words added and removed, counted from the blocks the server sent. */
export function countWords(comparison: Comparison): { addedWords: number; removedWords: number } {
  let addedWords = 0, removedWords = 0;
  for (const { change, text } of comparison.blocks) {
    if (change === "added") addedWords += words(text);
    if (change === "removed") removedWords += words(text);
  }
  return { addedWords, removedWords };
}

type Failed = { kind: "not-found" | "signed-out" | "error" };
export type Read<T> = { kind: "ready"; value: T } | Failed;

function failed(status: number): Failed {
  return { kind: status === 404 ? "not-found" : status === 401 ? "signed-out" : "error" };
}

/**
 * The submitted versions of the newest page the server sends. The contract of work.versions.get has no query
 * schema (no `beforeRevision`), so older pages cannot be asked for yet; `nextBeforeRevision` is left unread.
 * TODO(ugovor): page back when the contract names the query.
 */
export async function readSubmittedVersions(
  client: ComparisonApi, documentId: string, signal?: AbortSignal, limit = Infinity,
): Promise<Read<Version[]>> {
  try {
    signal?.throwIfAborted();
    const input = { params: { documentId }, query: undefined, body: undefined };
    // While names are hidden the first route answers 503 and the second one lists without submission times.
    const first = await client("work.versions.get", input);
    const page = first.ok || first.status !== 503 ? first : await client("work.versions-second.get", input);
    if (!page.ok) return failed(page.status);
    const submitted = page.body.versions.filter((version) => version.kind === "submission");
    return { kind: "ready", value: [...new Map(submitted.map((version) => [version.revision, version])).values()]
      .sort((a, b) => b.revision - a.revision).slice(0, limit) };
  } catch {
    return failed(0);
  }
}

export async function readComparison(
  client: ComparisonApi, documentId: string, from: number, to: number,
): Promise<Read<Comparison>> {
  if (from === to) return failed(0);
  try {
    const result = await client("work.compare.get", {
      params: { documentId }, query: { from: String(from), to: String(to) }, body: undefined,
    });
    if (!result.ok) return failed(result.status);
    const { body } = result;
    if (body.from !== from || body.to !== to) return failed(0);
    return { kind: "ready", value: body };
  } catch {
    return failed(0);
  }
}
