// LEKTA-D0 (DAN-1625): "Provjeri rad". The work's last saved version comes as .docx from the server's own export
// (the same file as "Preuzmi kao Word"), stays in memory, and Lekta's full analysis reads it in this browser with the
// faculty's profile. Nothing new is sent anywhere; the profile is the assignment's, never a guess.
import type { Door } from "../../lekta/izvjestaj/model";
import type { WorkDocxResult } from "../../../../../../src/client/work-export";
import type { RulesRead } from "../format-check/format-rules-port";
import { docxParagraphsOf, findingsOf, type DocxParagraph, type Finding } from "./model";

export type Steps = {
  /** The work's last saved version; null when it has none yet. */
  latest: (documentId: string) => Promise<{ versionId: string; savedAt: string } | null | "unavailable">;
  docx: (documentId: string, versionId: string, signal: AbortSignal) => Promise<WorkDocxResult>;
  rules: (assignmentId: string) => Promise<RulesRead>;
  /** Lekta, loaded on the first check only. */
  lekta: () => Promise<Door>;
};

export type Outcome =
  | { kind: "notSaved" | "pending" | "noProfile" | "signedOut" | "unavailable" | "failed" | "tooLong" }
  | { kind: "done"; savedAt: string; profile: string; findings: Finding[]; paragraphs: DocxParagraph[] };

/** The profile the assignment names, when Lekta has it; null otherwise (another profile would give other findings). */
export function profileFor(read: RulesRead, profiles: readonly { id: string }[]): string | null {
  if (read.kind !== "ready" || !read.faculty) return null;
  const id = read.faculty.profileId;
  return profiles.some((p) => p.id === id) ? id : null;
}

/** Runs the check; null when it was stopped (`signal`). */
export async function checkWork(
  work: { documentId: string; assignmentId?: string | undefined },
  steps: Steps,
  signal: AbortSignal,
  onProgress: (percent: number, text: string) => void = () => {},
): Promise<Outcome | null> {
  if (work.assignmentId === undefined) return { kind: "noProfile" };
  const [read, version, door] = await Promise.all([steps.rules(work.assignmentId), steps.latest(work.documentId), steps.lekta()]);
  if (signal.aborted) return null;
  if (read.kind === "signIn") return { kind: "signedOut" };
  if (version === null) return { kind: "notSaved" };
  if (version === "unavailable") return { kind: "unavailable" };
  const profile = profileFor(read, door.profiles());
  if (profile === null) return { kind: read.kind === "ready" ? "noProfile" : "unavailable" };
  const docx = await steps.docx(work.documentId, version.versionId, signal);
  if (signal.aborted) return null;
  if (!docx.ok) return { kind: docx.reason === "signedOut" ? "signedOut" : "unavailable" };
  const current = () => !signal.aborted;
  try {
    const file = new File([await docx.blob.arrayBuffer()], "rad.docx");
    if (!current()) return null;
    const report = await door.analyze(file, profile, (p, t) => { if (current()) onProgress(p, t); }, current);
    if (!current()) return null;
    return { kind: "done", savedAt: version.savedAt, profile: report.profile, findings: findingsOf(report), paragraphs: docxParagraphsOf(report) };
  } catch (error) {
    if (door.cancelled(error) || !current()) return null;
    const text = error instanceof Error ? `${error.name} ${error.message}` : "";
    return { kind: /time|istek|predugo/i.test(text) ? "tooLong" : "failed" };
  }
}
