import type { NewEntry } from "./whats-new";

/**
 * NTE-UPU-1: what changed in the teacher's guide, newest first. Every entry points to a section that exists
 * (whats-new.test.ts) and says only what the guide now explains.
 */
export const teacherWhatsNewHr: readonly NewEntry[] = [
  {
    since: "2026-12-19",
    groupId: "pregled",
    sectionId: "predaje",
    text: "Predaje zadatka: skupno preuzimanje, produljenje roka i vraćanje na doradu za odabrane studente.",
  },
  {
    since: "2026-12-19",
    groupId: "prigovor",
    sectionId: "prigovor",
    text: "Objašnjenja i prigovori studenta: gdje ih vidite i tko ih vidi.",
  },
];
