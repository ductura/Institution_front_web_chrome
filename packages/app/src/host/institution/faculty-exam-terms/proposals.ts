// NF-A-PRIJEDLOZI-ROKOVA-WEB: the administrator's reading and decision of exam-period proposals that the faculty's
// tool delivered (institution.faculty-exam-term-proposals.get / confirm / reject). A proposal is data until the
// administrator decides: nothing here writes an exam period except confirm, and a refusal is never shown as a decision.
import type { ListRead } from "../../shared/actions/action-list";
import { settleWrite } from "../../shared/actions/write-outcome";
import { isDay, type Kind, type TermsCall } from "./model";

export type Proposal = {
  proposalId: string; name: string; startsOn: string; endsOn: string; kind: Kind; granularity: "period" | "written_window";
  partOf: { name: string; startsOn: string } | null; scopeNote: string | null;
  sourceUrl: string; sourceSha256: string; fetchedAt: string; tool: string; loadedAt: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SHA = /^[0-9a-f]{64}$/;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length >= 1 && v.length <= max;

/** A wrong shape is dropped as a whole row's doubt: the list is then "unavailable", never a shorter list. */
export function parseProposal(v: unknown): Proposal | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const outer = o.parent;
  const partOk = outer === null || (typeof outer === "object" && outer !== null && isText((outer as Record<string, unknown>).name, 120) && isDay(String((outer as Record<string, unknown>).startsOn)));
  if (typeof o.proposalId !== "string" || !UUID.test(o.proposalId) || !isText(o.name, 120)) return null;
  if (typeof o.startsOn !== "string" || !isDay(o.startsOn) || typeof o.endsOn !== "string" || !isDay(o.endsOn)) return null;
  if (o.kind !== "regular" && o.kind !== "preterm" && o.kind !== "extraordinary") return null;
  if (o.granularity !== "period" && o.granularity !== "written_window") return null;
  if (!partOk || !(o.scopeNote === null || isText(o.scopeNote, 500))) return null;
  if (!isText(o.sourceUrl, 2048) || !/^https:\/\//.test(o.sourceUrl)) return null;
  if (typeof o.sourceSha256 !== "string" || !SHA.test(o.sourceSha256)) return null;
  if (!isText(o.fetchedAt, 40) || !isText(o.tool, 200) || !isText(o.loadedAt, 40)) return null;
  return {
    proposalId: o.proposalId, name: o.name, startsOn: o.startsOn, endsOn: o.endsOn, kind: o.kind, granularity: o.granularity,
    partOf: outer === null ? null : { name: (outer as { name: string }).name, startsOn: (outer as { startsOn: string }).startsOn },
    scopeNote: o.scopeNote as string | null, sourceUrl: o.sourceUrl, sourceSha256: o.sourceSha256, fetchedAt: o.fetchedAt, tool: o.tool, loadedAt: o.loadedAt,
  };
}

export async function readProposals(call: TermsCall): Promise<ListRead<Proposal[]>> {
  try {
    const r = await call("institution.faculty-exam-term-proposals.get", { params: undefined, query: {}, body: undefined });
    if (!r.ok) return { kind: r.status === 401 ? "signedOut" : r.status === 403 ? "denied" : "unavailable" };
    const rows = (r.body as { proposals?: unknown } | null)?.proposals;
    if (r.status !== 200 || !Array.isArray(rows)) return { kind: "unavailable" };
    const proposals = rows.map(parseProposal);
    return proposals.every((p): p is Proposal => p !== null) ? { kind: "ok", value: proposals } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

const hasTermId = (body: unknown) => {
  const termId = (body as { termId?: unknown } | null)?.termId;
  return typeof termId === "string" && UUID.test(termId);
};

/** 200 { termId } is a confirmation; an answer without a term id is not one. */
export const confirmProposal = (call: TermsCall, proposalId: string) =>
  settleWrite(() => call("institution.faculty-exam-term-proposals.confirm.post", { params: { proposalId }, query: undefined, body: undefined }), { expected: (r) => r.status === 200 && hasTermId(r.body) });

/** 204 is a rejection; 404 (not this institution's, or already decided) is a refusal, never a rejection. */
export const rejectProposal = (call: TermsCall, proposalId: string) =>
  settleWrite(() => call("institution.faculty-exam-term-proposals.reject.post", { params: { proposalId }, query: undefined, body: undefined }), { expected: (r) => r.status === 204 });

/** The whole hash in eight groups of eight, so it breaks into lines at 320 px (WCAG 1.4.10) without losing a character. */
export const groupedHash = (sha: string): string => (sha.match(/.{8}/g) ?? []).join(" ");

/** The source's host for the link text; the full address stays in the link and its title. */
export const hostOf = (url: string): string => { try { return new URL(url).host; } catch { return url; } };
