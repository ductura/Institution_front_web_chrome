"use client";

// WEB-V21-STEM-LATEX-IZVOZ: the "LaTeX (rad.tex)" item of the Izvezi menu. The file is built in the browser from
// the work the editor holds (editor JSON -> canonical document v4 -> `buildTex`); nothing is sent to the server.
// The citation style is the institution's (read once, display only); where it cannot be read the item says so
// instead of exporting in a style the institution did not choose. babel follows the work's language. A work with
// pictures or sources is saved as rad.zip: the pictures, and the list of sources as .bib, RIS and CSL JSON.
import type { Editor } from "@tiptap/core";
import { useEffect, useState } from "react";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import {
  assignYearSuffixes, formatBibliographyEntry, formatCitationInText, formatNumericCitation, sortBibliography,
} from "../../../../../editor-core/src/document/citation/format.ts";
// The numbered list line: IEEE has its own form there, the other styles keep the shared one.
import { formatNumberedBibliographyEntry } from "../../../../../editor-core/src/document/citation/numbered.ts";
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import { basicDocumentV5 } from "../sources-mention/basic-references-v5";
import { missingSourceFields } from "../../../../../editor-core/src/document/document/validate-sources.ts";
import { SOURCE_TYPES, type CanonicalDocumentV5, type DocumentSourceV5 } from "../../../../../editor-core/src/document/document/schema.ts";
import type { DocumentSource } from "../../../../../editor-core/src/document/document/index.ts";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/index.ts";
import { tiptapToCanonicalV4, tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4.ts";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { liveInstitutionStyle, type InstitutionStyleRead } from "../citation-styles/use-institution-style";
import { useRulesVersion } from "../rules/work-rules/rules-changed";
import { bytesOf, sha256Hex } from "../attachments/model";
import type { AttachmentRead } from "../../../../../../src/client/work-attachments";
import { createApi } from "../../../../../../src/client/api";
import { readFormatRules, type ReadRules } from "../format-check/format-rules-port";
import { facultyPageFormat } from "../page-format/page-format-of";
import { literatureFile, type ExportFormat } from "../bibliography/student/export-refs";
import { buildTex, TEX_FILE, TEX_PACKAGE_FILE, type TexCitations, type TexImages, type TexLanguage, type TexPage } from "./latex";
import { buildStoredZip } from "./latex-zip";
import { stemHr as t } from "./messages.hr";

export type LatexMenuItem = { readonly id: "latex"; readonly label: string; readonly disabled: boolean; readonly hint?: string };

/** The work page's assignment id, from the address (the toolbar is not given it); null outside `/student/radni-prostor/<id>`. */
export function assignmentIdFromPath(pathname: string): string | null {
  const match = /^(?:\/aplikacija)?\/student\/radni-prostor\/([^/]+)\/?$/u.exec(pathname);
  return match?.[1] ?? null;
}

/**
 * The institution's style as TexCitations for one build (it keeps state: the numbers of a numeric style are given
 * in the order `buildTex` meets the citations). Author-date styles use one suffixed copy of every source for the
 * in-text citations and the bibliography alike, so `2020a` and `2020b` read the same in both places.
 */
export function texCitationsOf(style: CitationStyle, sources: readonly DocumentSourceV5[] = []): TexCitations {
  type Src = Parameters<typeof formatBibliographyEntry>[0];
  const suffixed = new Map<string, Src>(
    (assignYearSuffixes(sources.filter(s => (SOURCE_TYPES as readonly string[]).includes(s.type) && missingSourceFields(s).length === 0).map((s) => s as unknown as Src)) as unknown as { id: string }[]).map((s) => [s.id, s as unknown as Src]),
  );
  const as = (s: DocumentSource): Src => suffixed.get(s.id) ?? (s as unknown as Src);
  if (style.style === "numeric") {
    const numbers = new Map<string, number>();
    const numberOf = (s: DocumentSource): number => {
      if (!numbers.has(s.id)) numbers.set(s.id, numbers.size + 1);
      return numbers.get(s.id)!;
    };
    return {
      inText: (source, locator) => formatNumericCitation(numberOf(source), style, locator),
      entry: (source) => formatNumberedBibliographyEntry(numberOf(source), as(source), style),
      order: (list) => [...list].sort((x, y) => numberOf(x) - numberOf(y)),
    };
  }
  return {
    inText: (source, locator) => formatCitationInText(as(source), style, locator),
    entry: (source) => formatBibliographyEntry(as(source), style),
    order: (list) => sortBibliography(list.map(as)) as unknown as readonly DocumentSource[],
  };
}

/**
 * The citations of one build. A v5 work with a source or a citation the style engine cannot take (an added type, an
 * incomplete or extended record) reads as it does on paper: what was recorded, numbered in order of first mention.
 */
export function citationsFor(doc: CanonicalDocumentV4 | CanonicalDocumentV5, style: CitationStyle): TexCitations {
  const basic = doc.schemaVersion === 5 ? basicDocumentV5(doc, false) : null;
  if (basic === null) return texCitationsOf(style, doc.sources);
  const number = (s: DocumentSource) => basic.numbers.get(s.id)!;
  return {
    inText: () => "",
    words: (citation) => basic.citations.get(citation) ?? null,
    entry: (source) => basic.literature[number(source) - 1]!,
    order: (list) => [...list].sort((x, y) => number(x) - number(y)),
  };
}

/** Where the style stands for the item: usable, still loading, or not readable (never silently another style). */
export type LatexStyle =
  | { readonly kind: "ready"; readonly style: CitationStyle }
  | { readonly kind: "loading" }
  | { readonly kind: "failed" };

export function latexStyleOf(read: InstitutionStyleRead | null): LatexStyle {
  if (read === null) return { kind: "ready", style: citationStyleOf(DEFAULT_STYLE_ID)! };
  if (read.kind === "loading") return { kind: "loading" };
  // "fallback": the institution's style is not one we have; its FPZG stand-in is for the screen, never for a file.
  if (read.kind === "error" || read.kind === "fallback" || read.kind === "unknown") return { kind: "failed" };
  return { kind: "ready", style: read.style };
}

/** The style for the work at `assignmentId` (null: no assignment in the address, the default style is used). */
export function useLatexStyle(assignmentId: string | null): LatexStyle {
  const [read, setRead] = useState<{ for: string; read: InstitutionStyleRead } | null>(null);
  const version = useRulesVersion();
  useEffect(() => {
    if (assignmentId === null) return;
    let live = true;
    void liveInstitutionStyle(assignmentId).then((r) => { if (live) setRead({ for: assignmentId, read: r }); }, () => { if (live) setRead({ for: assignmentId, read: { kind: "error" } }); });
    return () => { live = false; };
  }, [assignmentId, version]);
  if (assignmentId === null) return latexStyleOf(null);
  return latexStyleOf(read !== null && read.for === assignmentId ? read.read : { kind: "loading" });
}

const isV4 = (editor: Editor, schemaVersion: number | undefined): boolean =>
  (schemaVersion === 4 || schemaVersion === 5) && !!editor.schema.nodes.formula && !!editor.schema.nodes.codeBlock;

/** The item: off, with its reason, when the work is not in schema v4, the style is not ready or there is no editor. */
export function latexMenuItem(editor: Editor | null, schemaVersion: number | undefined, style: LatexStyle): LatexMenuItem {
  const off = (hint: string): LatexMenuItem => ({ id: "latex", label: t.latex.menuItem, disabled: true, hint });
  if (!editor || editor.isDestroyed) return off(t.latex.menuInvalid);
  if (!isV4(editor, schemaVersion)) return off(t.latex.menuNeedsV4);
  if (style.kind === "loading") return off(t.latex.menuStyleLoading);
  if (style.kind === "failed") return off(t.latex.menuStyleFailed);
  return { id: "latex", label: t.latex.menuItem, disabled: false, hint: t.latex.menuNote };
}

export type LatexBuild = { readonly ok: true; readonly tex: string } | { readonly ok: false; readonly reason: string };

/** The `.tex` text of the work in the editor; the same work gives the same text. Refuses what is not a valid v4 work. */
export function buildLatexOf(editor: Editor | null, schemaVersion: number | undefined, style: LatexStyle, title = ""): LatexBuild {
  const item = latexMenuItem(editor, schemaVersion, style);
  if (item.disabled || !editor || style.kind !== "ready") return { ok: false, reason: item.hint ?? t.latex.menuInvalid };
  // ED-OGL-POPISI: a v5 work projects as v5; the .tex reads the v4 fields it shares (list levels come later).
  const candidate = schemaVersion === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
  if (!candidate.ok) return { ok: false, reason: t.latex.menuInvalid };
  return { ok: true, tex: buildTex(candidate.doc as unknown as CanonicalDocumentV4, { title, citations: citationsFor(candidate.doc, style.style) }) };
}

/** The language of the work of `assignmentId`; null when the server does not say (never guessed). */
export async function readWorkLanguage(call: ReturnType<typeof createApi>, assignmentId: string): Promise<TexLanguage | null> {
  try {
    const answer = await call("student-work.works.get", { params: undefined, query: undefined, body: undefined });
    return answer.ok ? answer.body.works.find((w) => w.assignmentId === assignmentId)?.language ?? null : null;
  } catch {
    return null;
  }
}

/** The language of the work on the page; Croatian where the address names no work. */
async function liveWorkLanguage(): Promise<TexLanguage | null> {
  const assignmentId = assignmentIdFromPath(window.location.pathname);
  return assignmentId === null ? "hr" : readWorkLanguage(createApi(), assignmentId);
}

/** Whether the assignment's format rules allow Times New Roman; false where they cannot be read (never guessed). */
export async function readWorkTimes(assignmentId: string, read?: ReadRules): Promise<boolean> {
  const answer = await readFormatRules(assignmentId, read);
  if (answer.kind !== "ready" || answer.rules.font === null) return false;
  return answer.rules.font.split(/\s+ili\s+|,|\//iu).some((name) => name.trim().toLowerCase() === "times new roman");
}

async function liveWorkTimes(): Promise<boolean> {
  const assignmentId = assignmentIdFromPath(window.location.pathname);
  return assignmentId !== null && readWorkTimes(assignmentId);
}

/**
 * The page of the export, read as the server's Word and PDF read it: margins only from a verified margins rule,
 * size and spacing as the faculty's package states them. Undefined where there is no package or it cannot be read.
 */
export async function readWorkPage(assignmentId: string, read?: ReadRules): Promise<TexPage | undefined> {
  const format = facultyPageFormat(await readFormatRules(assignmentId, read));
  if (format === null) return undefined;
  const margins = format.known.margins ? format.margins : { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 };
  const size = format.size >= 8 && format.size <= 24 ? format.size : 12;
  const spacing = format.spacing >= 1 && format.spacing <= 3 ? format.spacing : 1.5;
  return { margins, size, spacing };
}

async function liveWorkPage(): Promise<TexPage | undefined> {
  const assignmentId = assignmentIdFromPath(window.location.pathname);
  return assignmentId === null ? undefined : readWorkPage(assignmentId);
}

/** The files of the list of sources that go into the package, next to rad.tex. */
const SOURCE_FORMATS: readonly ExportFormat[] = ["bibtex", "ris", "csl-json"];

/** Downloads rad.tex; false (and no file) when the work cannot be built or the browser refuses. */
export function downloadLatex(editor: Editor | null, schemaVersion: number | undefined, style: LatexStyle, title = ""): boolean {
  const built = buildLatexOf(editor, schemaVersion, style, title);
  if (!built.ok) return false;
  try {
    downloadBlob(new Blob([built.tex], { type: "application/x-tex;charset=utf-8" }), TEX_FILE);
    return true;
  } catch {
    return false;
  }
}

const EXTENSION = { "image/png": "png", "image/jpeg": "jpg" } as const;
const encoder = new TextEncoder();

export type LatexPackage =
  | { readonly ok: true; readonly fileName: string; readonly blob: Blob; readonly images: number }
  | { readonly ok: false; readonly reason: string };

/** The pictures of a work by attachment id, in the order the work first uses them. */
export function imageAttachmentIds(doc: CanonicalDocumentV4): string[] {
  const ids: string[] = [];
  for (const n of doc.nodes) if (n.type === "image" && n.attachmentId !== undefined && !ids.includes(n.attachmentId)) ids.push(n.attachmentId);
  return ids;
}

/**
 * The export of a work: `rad.tex` alone when it has no source and no picture with a file, otherwise `rad.zip` with
 * `rad.tex`, `literatura.bib`, `.ris` and `.json` (all sources of the work) and the pictures under `slike/`. Every picture is read once and checked against the digest the work holds; one that
 * cannot be read or does not match stops the export with a reason, it is never left out or replaced by another.
 */
export async function buildLatexPackage(
  doc: CanonicalDocumentV4, title: string, citations: TexCitations, read: (attachmentId: string) => Promise<AttachmentRead>,
  language: TexLanguage = "hr", times = false, page?: TexPage,
): Promise<LatexPackage> {
  const ids = imageAttachmentIds(doc);
  if (ids.length === 0 && doc.sources.length === 0) return { ok: true, fileName: TEX_FILE, blob: new Blob([buildTex(doc, { title, citations, language, times, page })], { type: "application/x-tex;charset=utf-8" }), images: 0 };
  const digestOf = new Map(doc.nodes.flatMap((n) => (n.type === "image" && n.attachmentId !== undefined ? [[n.attachmentId, n.attachmentSha256] as const] : [])));
  const images = new Map<string, { path: string }>();
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const [i, id] of ids.entries()) {
    let got: AttachmentRead;
    try { got = await read(id); } catch { got = { kind: "unavailable" }; }
    if (got.kind !== "ready") return { ok: false, reason: got.kind === "signedOut" ? t.latex.imageSignedOut : t.latex.imageUnreadable };
    const digest = await sha256Hex(got.bytes);
    if (digest === null || digest !== got.sha256 || (got.blurred !== true && digest !== digestOf.get(id))) return { ok: false, reason: t.latex.imageMismatch };
    const path = `slike/slika-${i + 1}.${EXTENSION[got.mediaType]}`;
    images.set(id, { path });
    files.push({ name: path, bytes: got.bytes });
  }
  const tex = buildTex(doc, { title, citations, language, times, page, images: images as TexImages });
  const lists = doc.sources.length === 0 ? [] : SOURCE_FORMATS.map((format) => {
    const list = literatureFile(format, doc.sources);
    return { name: list.fileName, bytes: encoder.encode(list.text) };
  });
  const zip = buildStoredZip([{ name: TEX_FILE, bytes: encoder.encode(tex) }, ...lists, ...files]);
  if (!zip.ok) return { ok: false, reason: zip.reason === "too-big" || zip.reason === "too-many" ? t.latex.packageTooBig : t.latex.menuInvalid };
  return { ok: true, fileName: TEX_PACKAGE_FILE, blob: new Blob([new Uint8Array(zip.bytes)], { type: "application/zip" }), images: ids.length };
}

export type LatexDownload = { readonly ok: true; readonly fileName: string; readonly images: number } | { readonly ok: false; readonly reason: string };

/** Builds the export of the work in the editor (reading its pictures through `read`) and saves it; says why when it cannot. */
export async function downloadLatexPackage(
  editor: Editor | null, schemaVersion: number | undefined, style: LatexStyle, read: (attachmentId: string) => Promise<AttachmentRead>, title = "",
  readLanguage: () => Promise<TexLanguage | null> = liveWorkLanguage, readTimes: () => Promise<boolean> = liveWorkTimes,
  readPage: () => Promise<TexPage | undefined> = liveWorkPage,
): Promise<LatexDownload> {
  const item = latexMenuItem(editor, schemaVersion, style);
  if (item.disabled || !editor || style.kind !== "ready") return { ok: false, reason: item.hint ?? t.latex.menuInvalid };
  // A v5 work projects as v5, as in `buildLatexOf`.
  const candidate = schemaVersion === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
  if (!candidate.ok) return { ok: false, reason: t.latex.menuInvalid };
  const doc = candidate.doc as unknown as CanonicalDocumentV4;
  const language = await readLanguage();
  if (language === null) return { ok: false, reason: t.latex.languageUnavailable };
  const built = await buildLatexPackage(doc, title, citationsFor(candidate.doc, style.style), read, language, await readTimes(), await readPage());
  if (!built.ok) return built;
  try {
    downloadBlob(built.blob, built.fileName);
    return { ok: true, fileName: built.fileName, images: built.images };
  } catch {
    return { ok: false, reason: t.latex.failed };
  }
}
