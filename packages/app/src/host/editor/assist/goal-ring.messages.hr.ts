import { plural } from "../toolbar/counters";

export const goalRingHr = {
  total: (words: number, goal: number, partial: boolean) =>
    `${partial ? "Poglavlja s ciljem" : "Ukupno"}: ${words} od ${goal} ${plural(goal, ["riječ", "riječi", "riječi"])}`,
  noGoal: (words: number) => `${words} ${plural(words, ["riječ", "riječi", "riječi"])}, bez cilja`,
};
