import { messagesHr } from "@/lib/i18n/messages.hr";
import type { Place } from "./event-facts";

export const eventMessages = {
  title: "Pet pitanja o ovoj promjeni",
  notes: "Promjene teksta fusnota",
  table: "Promjene teksta tablice",
  cell: (row: number, column: number) => `Redak ${row}, stupac ${column}`,
  added: "Dodano",
  removed: "Uklonjeno",
  what: "Što",
  when: "Kada",
  where: "Gdje",
  why: "Zašto",
  how: "Kako",
  editor: "U uređivaču",
  cited: "Navedeni izvori",
  citedNote: "Izvori koje ti odlomci navode u posljednjem provjerenom stanju rada.",
  characters: (added: number, removed: number) =>
    added || removed
      ? [added && `Dodano znakova: ${added}.`, removed && `Uklonjeno znakova: ${removed}.`].filter(Boolean).join(" ")
      : "Bez promjene teksta.",
  moment: (session: string | null, step: number) => `Promjena ${step}` + (session ? `, ${session.toLowerCase()}` : "") + ".",
  firstStep: (sequence: number, segment: number) => `Prvi korak pripada događaju broj ${sequence} u odsječku ${segment}.`,
  lateTitle: "Naknadno primljeni odsječci",
  lateScope: "Poslužitelj je ove odsječke označio kao naknadno primljene. Ovdje su samo odsječci s promjenama u reprodukciji, neovisno o filtrima.",
  lateTimes: "Kraj odsječka bilježi uređaj, a primitak poslužitelj. Iz tih vremena ne vidi se razlog razlike.",
  lateStep: (step: number, segment: number) => `Prikaži promjenu ${step} iz odsječka ${segment}`,
  latePrevious: "Prethodni odsječci",
  lateNext: "Sljedeći odsječci",
  noArrival: "Vrijeme primitka nije dostupno.",
  deviceTime: (device: string, deviceZone: string, zagreb: string, zagrebZone: string) =>
    `${device} po satu uređaja (${deviceZone}), a u Zagrebu ${zagreb} (${zagrebZone})`,
  arrival: (recorded: string, received: string, late: boolean, reversed: boolean) =>
    `Zabilježeni kraj odsječka: ${recorded}. Primitak na poslužitelju: ${received}.` +
    (late ? " Odsječak je stigao naknadno. Razlog naknadnog primitka nije poznat." : "") +
    (reversed ? " Vrijeme je nesigurno. Prema prikazanim vremenima poslužitelj je primio odsječak prije njegova zabilježenog kraja." : ""),
  sentence: (label: string) => label.charAt(0).toLocaleUpperCase("hr") + label.slice(1).replace(/\.$/, "") + ".",
  place: ({ ordinal, chapter }: Place) => `Odlomak ${ordinal} u posljednjem provjerenom stanju rada` + (chapter ? `, poglavlje „${chapter}”` : "") + ".",
  gone: "Odlomak nije u posljednjem provjerenom stanju rada.",
  goneMany: (n: number) => `Odlomaka kojih nema u posljednjem provjerenom stanju rada: ${n}.`,
  placeUnavailable: "Nema dostupnih odlomaka za provjeru mjesta promjene.",
  sourcesUnavailable: "Nema dostupnih odlomaka za provjeru navoda.",
  noPlace: "Zapis ne navodi odlomak.",
  more: (n: number) => `Još odlomaka: ${n}.`,
  noReason: "Iz same promjene ne vidi se razlog.",
  /** R-61: how the claim is known, by the signed source of the change; the name the process summary uses. */
  level: (kind: keyof typeof messagesHr.summary.evidenceKinds) => {
    const label = `${messagesHr.summary.evidenceKind}: ${messagesHr.summary.evidenceKinds[kind]}.`;
    return kind === "imported" ? `${label} U ovom zapisu nema podataka o nastanku sadržaja prije uvoza.` : label;
  },
  sourcesTitle: "Izvori po odlomcima u posljednjem provjerenom stanju rada",
  sourcesLead: "Izvori su poredani kako se prvi put pojavljuju u radu. Odabir odlomka otvara njegovu zadnju zabilježenu promjenu.",
  sourcesNone: "U pregledanim odlomcima nema navoda izvora.",
  sourcesLimit: "Navodi unutar tablica nisu obuhvaćeni.",
  paragraph: (ordinal: number) => `Odlomak ${ordinal}`,
};
