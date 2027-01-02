// OC-26: what a teacher wrote for the student and did not publish, kept in this tab alone so that a reload does not lose
// it. It never goes to the server: every send there reaches the student. Sign-out removes it (src/client/device-forget.ts).
import { deviceOwner } from "@/client/device-forget";

import type { Bound } from "../shown-submission";

export type Feedback = { text: string; ticked: ReadonlySet<string>; texts: ReadonlyMap<string, string>; excluded: ReadonlySet<string> };
/** `bound`: the submission it was written for. */
export type PublicationDraft = Feedback & { bound: Bound };

const keyOf = (documentId: string) => `ductura.publication-draft:${documentId}`;

function store(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

const written = ({ text, ticked, texts, excluded }: Feedback): boolean =>
  text.trim() !== "" || ticked.size > 0 || excluded.size > 0 || [...texts.values()].some((value) => value.trim() !== "");

export function dropPublicationDraft(documentId: string): void {
  try {
    store()?.removeItem(keyOf(documentId));
  } catch {
    // The draft stays and is offered again.
  }
}

/** A draft with nothing in it is not kept. */
export function keepPublicationDraft(documentId: string, rubricVersion: number, draft: PublicationDraft): void {
  if (!written(draft)) { dropPublicationDraft(documentId); return; }
  const { bound, text, ticked, texts, excluded } = draft;
  try {
    store()?.setItem(keyOf(documentId), JSON.stringify({
      owner: deviceOwner(), rubricVersion, bound, text, ticked: [...ticked], texts: [...texts], excluded: [...excluded],
    }));
  } catch {
    // The form still holds the text.
  }
}

const strings = (list: unknown): list is string[] => Array.isArray(list) && list.every((item) => typeof item === "string");

/** The same person's draft. Under another rubric version the ticks and reasons no longer fit, so the texts alone return. */
export function readPublicationDraft(documentId: string, rubricVersion: number): PublicationDraft | null {
  try {
    const raw = store()?.getItem(keyOf(documentId)) ?? null;
    if (raw === null) return null;
    const { owner, rubricVersion: version, bound, text, ticked, texts, excluded } = JSON.parse(raw);
    if (owner === deviceOwner() && (bound === null || typeof bound === "string") && typeof text === "string"
      && strings(ticked) && strings(excluded) && Array.isArray(texts) && texts.every((pair) => strings(pair) && pair.length === 2)) {
      const same = version === rubricVersion;
      return { bound, text, ticked: new Set(same ? ticked : []), texts: new Map(texts as [string, string][]), excluded: new Set(same ? excluded : []) };
    }
  } catch {
    // Not a draft this page wrote.
  }
  dropPublicationDraft(documentId);
  return null;
}
