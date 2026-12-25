import type { Place } from "./event-facts";

export const eventMessages = {
  title: "Pet pitanja o ovoj promjeni",
  what: "Što",
  when: "Kada",
  where: "Gdje",
  why: "Zašto",
  how: "Kako",
  cited: "Navedeni izvori",
  citedNote: "Izvori koje ti odlomci navode u završnoj verziji.",
  characters: (added: number, removed: number) =>
    added || removed
      ? [added && `Dodano znakova: ${added}.`, removed && `Uklonjeno znakova: ${removed}.`].filter(Boolean).join(" ")
      : "Bez promjene teksta.",
  moment: (session: string | null, step: number) => `Promjena ${step}` + (session ? `, ${session.toLowerCase()}` : "") + ".",
  /** R-132: a late change with both times. It says how the record travelled, nothing of the writer. */
  late: (recorded: string, received: string) =>
    `Na poslužitelj je stigla naknadno. Vrijeme uređaja: ${recorded}. Vrijeme poslužitelja: ${received}.`,
  sentence: (label: string) => label.charAt(0).toLocaleUpperCase("hr") + label.slice(1).replace(/\.$/, "") + ".",
  place: ({ ordinal, chapter }: Place) => `Odlomak ${ordinal} završne verzije` + (chapter ? `, poglavlje „${chapter}”` : "") + ".",
  gone: "Odlomak nije u završnoj verziji.",
  goneMany: (n: number) => `Odlomaka kojih nema u završnoj verziji: ${n}.`,
  noPlace: "Zapis ne navodi odlomak.",
  more: (n: number) => `Još odlomaka: ${n}.`,
  noReason: "Razlog nije zabilježen.",
  /** R-61: how the claim is known, as the record itself says it. */
  level: (kind: string) => `Razina dokaza: ${kind}.`,
  sourcesTitle: "Izvori po odlomcima završne verzije",
  sourcesLead: "Izvori su poredani kako se prvi put pojavljuju u radu. Odabir odlomka otvara njegovu zadnju zabilježenu promjenu.",
  sourcesNone: "U odlomcima završne verzije nema navoda izvora.",
  sourcesLimit: "Navodi unutar tablica nisu obuhvaćeni.",
  paragraph: (ordinal: number) => `Odlomak ${ordinal}`,
};
