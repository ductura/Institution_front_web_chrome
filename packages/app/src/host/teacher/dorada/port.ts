// NAST-4 transport of the revision plan. There is no server route for it yet (see nast4\srv.md): the only
// implementation is a read-only example whose changes live in memory and are never saved. `saved` says so.
import type { DoradaData, Proof } from "./model";

export type DoradaPort = {
  /** True when changes reach the server; false for the example, which then says so in the sheet. */
  readonly saved: boolean;
  read(documentId: string): Promise<DoradaData>;
  confirm(documentId: string, due: string): Promise<DoradaData>;
  pin(documentId: string, itemId: string, inPlan: boolean): Promise<DoradaData>;
  /** "Zatraži pregled" / "Zadrži tekst". */
  requestReview(documentId: string, itemId: string, input: { kind: "edit" | "keep"; why: string }): Promise<DoradaData>;
  decide(documentId: string, proofId: string, accept: boolean, reason: string): Promise<DoradaData>;
};

const SEED: DoradaData = {
  versions: 3, confirmedDue: null,
  items: [
    { id: "i1", task: "Dopunite uvod jednim izvorom o uzorku.", chapter: "Uvod", inPlan: true },
    { id: "i2", task: "Obrazložite izbor metode u jednoj rečenici.", chapter: "Metodologija", inPlan: true },
    { id: "i3", task: "Provjerite broj ispitanika u zaključku.", chapter: "Zaključak", inPlan: false },
  ],
  proofs: [
    { id: "p1", itemId: "i1", kind: "edit", fromVersion: 1, toVersion: 2, why: "Dodala sam izvor o veličini uzorka.", day: "2026-12-10", status: "returned", reason: "Navedite i godinu izdanja." },
    { id: "p2", itemId: "i1", kind: "edit", fromVersion: 2, toVersion: 3, why: "Dopunila sam godinu izdanja.", day: "2026-12-12", status: "pending", reason: null },
  ],
};

/** Read-only example for the frame while the server has no plan route. Invented text only. */
export function examplePort(): DoradaPort {
  let state: DoradaData = SEED;
  const set = (next: DoradaData) => { state = next; return state; };
  return {
    saved: false,
    read: async () => state,
    confirm: async (_d, due) => set({ ...state, confirmedDue: due }),
    pin: async (_d, id, inPlan) => set({ ...state, items: state.items.map((i) => (i.id === id ? { ...i, inPlan } : i)) }),
    requestReview: async (_d, itemId, input) => {
      const to = input.kind === "keep" ? state.versions : state.versions + 1;
      const proof: Proof = { id: `p${state.proofs.length + 1}`, itemId, kind: input.kind, fromVersion: state.versions, toVersion: to, why: input.why, day: "2026-12-13", status: "pending", reason: null };
      return set({ ...state, versions: to, proofs: [...state.proofs, proof] });
    },
    decide: async (_d, proofId, accept, reason) => set({
      ...state,
      proofs: state.proofs.map((p) => (p.id === proofId ? { ...p, status: accept ? "accepted" : "returned", reason } : p)),
    }),
  };
}
