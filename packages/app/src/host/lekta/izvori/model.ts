import {
  analyzeSourceCrossCheckOffThread, cancelActiveSourceCrossCheck, READABLE_EXTENSIONS, workParagraphsFromFile,
  type ClaimKind, type SourceCrossCheckResult, type WorkParagraph,
} from "../../../../../lekta/ductura/izvori.mjs";

export type { ClaimKind, SourceCrossCheckResult, WorkParagraph };

/** At most this many source files at once and this many bytes in any one file; read before anything is opened. */
export const MAX_SOURCES = 10;
export const MAX_FILE_MB = 20;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
/** Claims shown at once (Lekta's own view shows the first 50 too). */
export const SHOWN_CLAIMS = 50;

/** The work is a chosen file or, without one, the pasted text. */
export type WorkChoice = { readonly file: File | null; readonly text: string };

export type Problem =
  | { kind: "noWork" } | { kind: "noSources" } | { kind: "tooMany" }
  | { kind: "unsupported"; fileName: string } | { kind: "tooBig"; fileName: string };

export const readable = (name: string): boolean => READABLE_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

/** What stops the check before it starts, or null when it can run. */
export function problemOf(work: WorkChoice, sources: readonly File[]): Problem | null {
  if (work.file === null && work.text.trim() === "") return { kind: "noWork" };
  if (sources.length === 0) return { kind: "noSources" };
  if (sources.length > MAX_SOURCES) return { kind: "tooMany" };
  for (const file of work.file === null ? sources : [work.file, ...sources]) {
    if (!readable(file.name)) return { kind: "unsupported", fileName: file.name };
    if (file.size > MAX_FILE_BYTES) return { kind: "tooBig", fileName: file.name };
  }
  return null;
}

/** Pasted text: every non-empty line is a paragraph, numbered from 1 as Lekta numbers a file's paragraphs. */
export function paragraphsFromText(text: string): WorkParagraph[] {
  return text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "").map((line, i) => ({ index: i + 1, text: line }));
}

export type OverlapRow = { paragraph: number; excerpt: string; fileName: string; count: number; sample: string };
export type ClaimRow = { paragraph: number; claim: string; kind: ClaimKind };
export type FoundRow = ClaimRow & { places: { fileName: string; context: string | null }[] };
export type View = {
  sources: string[];
  scanned: number;
  overlap: OverlapRow[];
  /** Paragraphs that match a source but already carry quotation marks and a reference. */
  marked: number;
  missing: ClaimRow[];
  missingTotal: number;
  found: FoundRow[];
  claimsChecked: number;
};

/** Lekta's result as the page shows it: only paragraphs without a visible quotation, claims split by whether a source has them. */
export function toView(result: SourceCrossCheckResult): View {
  const overlap = result.overlap.findings.filter((f) => f.flagged && f.bestMatch !== null).map((f) => ({
    paragraph: f.paragraphIndex, excerpt: f.excerpt, fileName: f.bestMatch!.sourceFileName, count: f.bestMatch!.overlapCount, sample: f.bestMatch!.sampleNgram,
  }));
  const row = (c: SourceCrossCheckResult["claims"][number]): ClaimRow => ({ paragraph: c.claim.paragraphIndex, claim: c.claim.raw, kind: c.claim.kind });
  const missing = result.claims.filter((c) => !c.foundInAnySource).map(row);
  const found = result.claims.filter((c) => c.foundInAnySource).slice(0, SHOWN_CLAIMS).map((c) => ({
    ...row(c), places: c.perSource.filter((s) => s.found).map((s) => ({ fileName: s.fileName, context: s.context })),
  }));
  return {
    sources: result.sourceFiles.map((f) => f.fileName),
    scanned: result.overlap.paragraphsScanned,
    overlap,
    marked: result.overlap.findings.filter((f) => !f.flagged).length,
    missing: missing.slice(0, SHOWN_CLAIMS),
    missingTotal: missing.length,
    found,
    claimsChecked: result.claims.length,
  };
}

export type Outcome =
  | { status: "done"; view: View }
  | { status: "empty" | "unsupported" | "tooLong" | "failed" };

/** Lekta, as the page uses it; a test gives its own. Every part runs in this browser. */
export type Door = {
  paragraphsOf: (file: File) => Promise<WorkParagraph[]>;
  analyze: (paragraphs: WorkParagraph[], sources: File[]) => Promise<SourceCrossCheckResult>;
  cancel: () => boolean;
};
export const LEKTA: Door = {
  paragraphsOf: workParagraphsFromFile,
  analyze: (paragraphs, sources) => analyzeSourceCrossCheckOffThread(paragraphs, sources),
  cancel: cancelActiveSourceCrossCheck,
};

/**
 * Reads the work and compares it with the sources through Lekta. A type Lekta does not read and Lekta's own time limit
 * (60 s, source-cross-check-client.ts) have their own outcome; any other failure (a damaged file) is "failed".
 * `current` says whether the page still wants this run: a run stopped while the work was being read returns null before
 * Lekta opens the sources, so it neither reads them nor stops the worker of a newer run (Lekta keeps one worker).
 */
export async function runCheck(work: WorkChoice, sources: readonly File[], door: Door = LEKTA, current: () => boolean = () => true): Promise<Outcome | null> {
  try {
    const paragraphs = work.file === null ? paragraphsFromText(work.text) : await door.paragraphsOf(work.file);
    if (!current()) return null;
    if (paragraphs.length === 0) return { status: "empty" };
    return { status: "done", view: toView(await door.analyze(paragraphs, [...sources])) };
  } catch (error) {
    if (error instanceof Error && error.name === "UnsupportedSourceMaterialError") return { status: "unsupported" };
    if (error instanceof Error && error.message.includes("predugo")) return { status: "tooLong" };
    return { status: "failed" };
  }
}
