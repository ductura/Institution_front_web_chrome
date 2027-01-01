// E11: a claim of the text, the page its citation names and the proof kept from that page. Derived from the work and
// the source's proofs; nothing new is stored beside them. Pure.
import type { SourceProof } from "@/client/source-proofs";
import type { CitePlace } from "../bibliography/student/bibliography-model";

/** A page as it is compared: without "str.", spaces and the kind of dash. */
export const pageKey = (page: string): string =>
  page.toLocaleLowerCase("hr").replace(/^\s*(?:str\.|s\.|p\.|pp\.)/u, "").replace(/\s+/gu, "").replace(/[‐-―−]/gu, "-").replace(/\.+$/u, "");

/** `null` for a source whose proofs could not be read, so that nothing is said about them. */
export type ProofsBySource = ReadonlyMap<string, readonly SourceProof[] | null>;

export type EvidenceRow = {
  key: string;
  place: CitePlace;
  state: "proof" | "noProof" | "noPage" | "unknown";
  /** Proofs from the cited page. */
  matches: readonly SourceProof[];
  /** The source's proofs from other pages, for the student to look through. */
  others: readonly SourceProof[];
};

export function evidenceRows(places: readonly CitePlace[], proofs: ProofsBySource): EvidenceRow[] {
  const seen = new Map<string, number>();
  return places.map((place) => {
    // The same sentence, source and page keeps its key when text elsewhere moves the citation.
    const base = JSON.stringify([place.sourceId, place.page, place.sentence]);
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const list = proofs.get(place.sourceId);
    const page = place.page === null ? "" : pageKey(place.page);
    const matches = (list ?? []).filter((p) => page !== "" && pageKey(p.page) === page);
    const others = (list ?? []).filter((p) => !matches.includes(p));
    const state = page === "" ? "noPage" : !list ? "unknown" : matches.length > 0 ? "proof" : "noProof";
    return { key: `${base}#${n}`, place, state, matches, others };
  });
}

type Store = Pick<Storage, "getItem" | "setItem">;
const storeKey = (documentId: string) => `ductura.editor.claim-evidence:${documentId}`;

/** The checks the student has set aside on this device. */
export function readDismissed(documentId: string, store: Store = localStorage): ReadonlySet<string> {
  try {
    const value: unknown = JSON.parse(store.getItem(storeKey(documentId)) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

export function writeDismissed(documentId: string, keys: ReadonlySet<string>, store: Store = localStorage): boolean {
  try {
    store.setItem(storeKey(documentId), JSON.stringify([...keys]));
    return true;
  } catch {
    return false;
  }
}
