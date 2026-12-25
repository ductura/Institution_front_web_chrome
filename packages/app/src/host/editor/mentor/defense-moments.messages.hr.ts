import { countHr } from "../../../../../../src/lib/i18n/hr.ts";

const characters = (n: number): string => countHr(n, "znak", "znaka", "znakova");

export const momentsHr = {
  title: "Trenuci iz Vašeg rada",
  intro: "Iz zapisa rada izdvojeni su trenuci o kojima možete govoriti na obrani. Označite one koje ste uvježbali. Oznake vidite samo Vi i ostaju na ovom uređaju.",
  load: "Izdvoji trenutke",
  loading: "Izdvajam trenutke…",
  retry: "Pokušaj ponovno",
  unavailable: "Trenuci se trenutačno ne mogu izdvojiti.",
  noVersions: "Predane verzije trenutačno nisu dostupne.",
  empty: "U zapisu još nema trenutaka za vježbu.",
  progress: (done: number, all: number): string => `Uvježbano: ${done} od ${all}`,
  practise: "Vježbaj",
  practiseOf: (what: string, at: string): string => `Vježbaj: ${what}, ${at}`,
  look: "Pogledaj",
  lookAt: (what: string, at: string): string => `Pogledaj u reprodukciji: ${what}, ${at}`,
  unsaved: "Oznake nisu spremljene na uređaju; vrijede dok je stranica otvorena.",
  first: "Početak rada",
  firstQuestion: "Kako ste započeli rad i od čega ste krenuli?",
  longest: "Najdulja sesija pisanja",
  longestQuestion: (at: string): string => `Na čemu ste radili u sesiji koja je počela ${at}?`,
  paste: (n: number): string => `Zalijepljen tekst, ${characters(n)}`,
  pasteQuestion: (at: string, n: number): string => `Odakle je tekst zalijepljen ${at} (${characters(n)}) i čemu služi u radu?`,
  version: (n: number): string => `${n}. predana verzija`,
  firstVersionQuestion: "Što ste htjeli postići prvom predanom verzijom?",
  versionQuestion: (n: number): string => `Što ste promijenili do ${n}. predane verzije i zašto?`,
} as const;
