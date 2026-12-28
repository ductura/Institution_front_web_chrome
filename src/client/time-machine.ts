/**
 * The student's reads for "Povijest verzija" (WEB-1504; plan M7.6).
 *
 * - work.versions.get: the saved versions of a work (checkpoints and submissions), read through createApi.
 * - work.compare.get: the difference between two versions, as the server's blocks of text.
 * - work.version.get: one saved version's canonical document, for reading only (PIL-D7-POVIJEST).
 *
 * Neither read carries duration, pace or the size of a change into the result (PRODUCT §5): a version is
 * its kind, revision and saved minute, a comparison is its blocks. Restoring a version is not
 * here. Any answer outside the closed shape is `unavailable`.
 *
 * Both reads go through createApi with the generated contract (Faza 3, WEB-2007).
 */
import { createApi } from "./api";
import { askWorkVersions } from "./work-versions";

/**
 * `savedMinute`: null for a submission while names are hidden from the teacher; a student always gets the time.
 * `name`: the student's own name of a saved point (a checkpoint only), 1 to 80 characters.
 */
export type TimeMachineVersion = { kind: "checkpoint" | "submission"; revision: number; savedMinute: string | null; name?: string; restoredFromRevision?: number };
export type TimeMachineBlock = { kind: "paragraph" | "bulletItem" | "quote" | "heading"; level?: number; change: "unchanged" | "removed" | "added"; text: string };
export type VersionsResult = { kind: "ready"; versions: TimeMachineVersion[]; more?: true } | { kind: "signedOut" | "unavailable" };
export type VersionResult = { kind: "ready"; revision: number; document: string } | { kind: "signedOut" | "notFound" | "unavailable" };
export type CompareResult = { kind: "ready"; blocks: TimeMachineBlock[] } | { kind: "signedOut" | "notFound" | "unavailable" };

export async function readTimeMachineVersions(documentId: string, api = createApi()): Promise<VersionsResult> {
  return readPage(documentId, api);
}

/** A revision stays on one page. Only a submission followed by its checkpoint may share a number. */
function orderedPage(versions: readonly TimeMachineVersion[], beforeRevision?: number): boolean {
  return versions.every(({ kind, revision }, index) => {
    if (!Number.isSafeInteger(revision) || revision < 1 || (beforeRevision !== undefined && revision >= beforeRevision)) return false;
    const previous = versions[index - 1];
    if (!previous || revision < previous.revision) return true;
    return revision === previous.revision && previous.kind === "submission" && kind === "checkpoint";
  });
}

async function readPage(documentId: string, api: ReturnType<typeof createApi>, beforeRevision?: number): Promise<VersionsResult> {
  try {
    const result = await askWorkVersions(documentId, api, beforeRevision);
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    const { versions, nextBeforeRevision } = result.body;
    if (nextBeforeRevision !== null && (!Number.isSafeInteger(nextBeforeRevision) || nextBeforeRevision < 2 ||
        nextBeforeRevision !== versions.at(-1)?.revision)) return { kind: "unavailable" };
    if ((beforeRevision !== undefined || nextBeforeRevision !== null) && !orderedPage(versions, beforeRevision)) {
      return { kind: "unavailable" };
    }
    if (versions.some((v) => "restoredFromRevision" in v &&
        (typeof v.restoredFromRevision !== "number" || !Number.isSafeInteger(v.restoredFromRevision) ||
          v.restoredFromRevision < 1 || v.restoredFromRevision >= v.revision))) return { kind: "unavailable" };
    return {
      kind: "ready",
      versions: versions.map((v) => {
        const { kind, revision, savedMinute } = v;
        const name = "name" in v ? (v as { name?: unknown }).name : undefined;
        const restoredFromRevision = "restoredFromRevision" in v ? v.restoredFromRevision as number : undefined;
        return { kind, revision, savedMinute, ...(typeof name === "string" && name.length > 0 && name.length <= 80 ? { name } : {}),
          ...(restoredFromRevision === undefined ? {} : { restoredFromRevision }) };
      }),
      // When more is true, the last revision is the exclusive cursor for the next page.
      ...(nextBeforeRevision !== null ? { more: true as const } : {}),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The student's own versions: a time is never withheld from the author, so a missing one is not a readable answer. */
export async function readOwnVersions(documentId: string, api = createApi()) {
  return ownVersions(await readTimeMachineVersions(documentId, api));
}

export async function readOlderOwnVersions(documentId: string, beforeRevision: number, api = createApi()) {
  if (!Number.isSafeInteger(beforeRevision) || beforeRevision < 2) return { kind: "unavailable" as const };
  return ownVersions(await readPage(documentId, api, beforeRevision));
}

function ownVersions(read: VersionsResult) {
  if (read.kind !== "ready") return read;
  const versions: (TimeMachineVersion & { savedMinute: string })[] = [];
  for (const version of read.versions) {
    if (typeof version.savedMinute !== "string") return { kind: "unavailable" as const };
    versions.push({ ...version, savedMinute: version.savedMinute });
  }
  return { ...read, versions };
}

/**
 * Names the newest saved text of the work as a point of its history (work.checkpoints.post). "saved" and
 * "alreadySaved" carry the revision the point is; "noSavedRevision" means nothing is saved on the server yet,
 * so no point was made. A point made after the work was submitted is not listed by the versions read, which is
 * why the caller reads the list again before it says the point is there.
 */
export type CheckpointResult =
  | { kind: "saved" | "alreadySaved"; revision: number }
  | { kind: "noSavedRevision" | "signedOut" | "unavailable" };

export async function postTimeMachineCheckpoint(documentId: string, name: string, api = createApi(), expectedRevision?: number): Promise<CheckpointResult> {
  if (expectedRevision !== undefined && (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1)) return { kind: "unavailable" };
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 80) return { kind: "unavailable" };
  try {
    // A precondition, never a choice of historical revision. Do not retry without it.
    const request = expectedRevision === undefined ? { name: trimmed } : { name: trimmed, expectedRevision };
    const result = await api("work.checkpoints.post", { params: { documentId }, query: undefined, body: request });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    const body = result.body as { outcome?: unknown; revision?: unknown };
    if (body.outcome === "no_saved_revision") return { kind: "noSavedRevision" };
    if ((body.outcome === "saved" || body.outcome === "already_saved") && Number.isSafeInteger(body.revision) && (body.revision as number) >= 1) {
      return { kind: body.outcome === "saved" ? "saved" : "alreadySaved", revision: body.revision as number };
    }
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function readTimeMachineComparison(documentId: string, from: number, to: number, api = createApi()): Promise<CompareResult> {
  if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to <= from) return { kind: "unavailable" };
  try {
    const result = await api("work.compare.get", { params: { documentId }, query: { from: String(from), to: String(to) }, body: undefined });
    if (!result.ok) {
      return { kind: result.status === 401 ? "signedOut" : result.status === 404 ? "notFound" : "unavailable" };
    }
    if (result.body.from !== from || result.body.to !== to) return { kind: "unavailable" };
    return {
      kind: "ready",
      blocks: result.body.blocks.map((block) => ({
        kind: block.kind, change: block.change, text: block.text, ...(block.kind === "heading" ? { level: block.level } : {}),
      })),
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** One saved version's canonical document as the server sends it; nothing here can change it. */
export async function readTimeMachineVersion(documentId: string, revision: number, api = createApi()): Promise<VersionResult> {
  if (!Number.isSafeInteger(revision) || revision < 1) return { kind: "unavailable" };
  try {
    const result = await api("work.version.get", { params: { documentId, revision: String(revision) }, query: {}, body: undefined });
    if (!result.ok) {
      return { kind: result.status === 401 ? "signedOut" : result.status === 404 ? "notFound" : "unavailable" };
    }
    if (!("document" in result.body) || result.body.revision !== revision) return { kind: "unavailable" };
    return { kind: "ready", revision: result.body.revision, document: result.body.document };
  } catch {
    return { kind: "unavailable" };
  }
}
