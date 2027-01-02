"use client";

// WEB-V20-STIL-ODABIR: the citation style of the institution, read once for an assignment from
// student.text-check-config.get (field citationStyle). Display only: the student does not choose, and the
// style comes from the session, so there is no institution to pass.
// FAK-4: once the work is known (noteWorkDocument) its own style is read first (work.citation-style.get: template,
// institution setting, then the faculty of the work). A server without that route answers from the field above.
// Only a style the server does not confirm can be chosen by the student (work.citation-style.put); the server keeps
// the choice and the exports print it. Outcomes, kept apart:
//  - style: the institution's style; with `faculty`, the exact style of the faculty it was read for;
//  - footnote (ED-CIJELI C-63): the footnote system (fusnote); notes are numbered over citations and formatted with the FPZG style;
//  - unknown: the server knows no style for the faculty; FPZG is shown as provisional until one is chosen;
//  - fallback: the id is not available here, the default FPZG style is used;
//  - error: the read failed (not "no data"); the consumer shows its own note and keeps FPZG.
import { useEffect, useState } from "react";

import { createApi } from "../../../../../../src/client/api.ts";
import type { CitationStyle } from "../../../../../editor-core/src/document/citation/index.ts";
import { citationStyleOf, DEFAULT_STYLE_ID, footnoteStyle, FOOTNOTE_STYLE_ID, isStyleId, SERVER_STYLE_IDS, type StyleId } from "./catalog";
import type { ApiCall } from "../../shared/api-call.ts";
import { readOnlyCitationStyle } from "../../shared/read-only-citation-style";
import { rulesChanged, useRulesVersion } from "../rules/work-rules/rules-changed";

export type InstitutionStyle =
  | { readonly kind: "style"; readonly id: StyleId; readonly style: CitationStyle; readonly unconfirmed?: true; readonly faculty?: string; readonly assignment?: true }
  | { readonly kind: "footnote"; readonly style: CitationStyle; readonly unconfirmed?: true; readonly faculty?: string; readonly assignment?: true }
  | { readonly kind: "unknown" }
  | { readonly kind: "fallback"; readonly id: StyleId; readonly style: CitationStyle }
  | { readonly kind: "error" };

export type InstitutionStyleRead = { readonly kind: "loading" } | InstitutionStyle;

export type StyleCall = ApiCall<"student.text-check-config.get">;

const fallback = () => ({ kind: "fallback" as const, id: DEFAULT_STYLE_ID, style: citationStyleOf(DEFAULT_STYLE_ID)! });

/** What a style id sent by the server is shown as. */
export function institutionStyleOf(id: unknown): Exclude<InstitutionStyle, { kind: "unknown" }> {
  if (isStyleId(id)) return { kind: "style", id, style: citationStyleOf(id)! };
  if (id === FOOTNOTE_STYLE_ID) return { kind: "footnote", style: footnoteStyle() };
  return fallback();
}

/** Reads the style through the shared client. Anything but a 200 with a body is "error", never "empty". */
export async function readInstitutionStyle(call: StyleCall, assignmentId: string): Promise<InstitutionStyle> {
  let answer: Awaited<ReturnType<StyleCall>>;
  try {
    answer = await call("student.text-check-config.get", { params: { assignmentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "error" };
  }
  if (!answer.ok || answer.status !== 200) return { kind: "error" };
  if (typeof answer.body !== "object" || answer.body === null) return { kind: "error" };
  return institutionStyleOf((answer.body as { citationStyle?: unknown }).citationStyle);
}

export type WorkStyleCall = ApiCall<"work.citation-style.get">;

/** The style of the work, or null when this server cannot say (no such route): the assignment's field answers then. */
export async function readWorkStyle(call: WorkStyleCall, documentId: string): Promise<InstitutionStyle | null> {
  let answer: Awaited<ReturnType<WorkStyleCall>>;
  try {
    answer = await call("work.citation-style.get", { params: { documentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "error" };
  }
  if (!answer.ok || answer.status !== 200) return answer.status === 503 || answer.status === 0 ? { kind: "error" } : null;
  const { id, family, confirmed } = answer.body;
  const shown = institutionStyleOf(family);
  if (shown.kind !== "style" && shown.kind !== "footnote") return family === null && !confirmed ? { kind: "unknown" } : null;
  // `id` is the exact style of the faculty ("hr:*"); the student's own choice comes without it.
  const own = id === null ? shown : { ...shown, faculty: id };
  return confirmed ? own : { ...own, unconfirmed: true };
}

const workDocuments = new Map<string, string>();

/** The editor names the work of an assignment; whoever read the style reads it again, for that work. */
export function noteWorkDocument(assignmentId: string, documentId: string): void {
  if (workDocuments.get(assignmentId) === documentId) return;
  workDocuments.set(assignmentId, documentId);
  rulesChanged();
}

export type ChooseStyleCall = ApiCall<"work.citation-style.put">;
/** "closed": the server takes no choice any more (the style is confirmed, or the work is submitted). */
export type StyleChoiceResult = "stored" | "closed" | "failed";

export async function chooseWorkStyle(call: ChooseStyleCall, documentId: string, style: string, advertised: readonly string[] = []): Promise<StyleChoiceResult> {
  if (readOnlyCitationStyle(style, advertised) || !(SERVER_STYLE_IDS as readonly string[]).includes(style)) return "failed";
  let answer: Awaited<ReturnType<ChooseStyleCall>>;
  try {
    answer = await call("work.citation-style.put", {
      params: { documentId }, query: undefined, body: { style: style as (typeof SERVER_STYLE_IDS)[number] },
    });
  } catch {
    return "failed";
  }
  const result = answer.ok && answer.status === 200 ? "stored" : !answer.ok && answer.status === 409 ? "closed" : "failed";
  if (result !== "failed") rulesChanged();
  return result;
}

export async function chooseAssignmentStyle(assignmentId: string, style: string, advertised: readonly string[] = []): Promise<StyleChoiceResult> {
  const documentId = workDocuments.get(assignmentId);
  return documentId === undefined ? "failed" : chooseWorkStyle(createApi(), documentId, style, advertised);
}

export async function liveInstitutionStyle(assignmentId: string): Promise<InstitutionStyle> {
  const documentId = workDocuments.get(assignmentId);
  const own = documentId === undefined ? null : await readWorkStyle(createApi(), documentId);
  if (own !== null) return own;
  const read = await readInstitutionStyle(createApi(), assignmentId);
  // The assignment's field does not say whether anyone chose its style: marked, so nothing calls it prescribed.
  return read.kind === "style" || read.kind === "footnote" ? { ...read, assignment: true } : read;
}

export function useInstitutionStyle(assignmentId: string): InstitutionStyleRead {
  const [state, setState] = useState<{ for: string; read: InstitutionStyle } | null>(null);
  const version = useRulesVersion();
  useEffect(() => {
    let live = true;
    void liveInstitutionStyle(assignmentId).then((read) => { if (live) setState({ for: assignmentId, read }); });
    return () => { live = false; };
  }, [assignmentId, version]);
  return state !== null && state.for === assignmentId ? state.read : { kind: "loading" };
}
