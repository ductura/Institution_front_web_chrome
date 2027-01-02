// OC-9, OC-45: the two switches of an assignment, the teacher's account beside the grade and the student's rule.
// The account is never a grade: the teacher writes it.
import type { Deduction } from "./port";

const hours = (seconds: number): string => {
  const total = Math.ceil(seconds / 3600);
  const days = Math.floor(total / 24);
  return days === 0 ? `${total} h` : total % 24 === 0 ? `${days} d` : `${days} d ${total % 24} h`;
};
const number = (value: number): string => value.toLocaleString("hr-HR", { maximumFractionDigits: 2 });

export const deductionLine = (d: Deduction): string =>
  d.kind === "per_day" ? `Za svaki započeti dan kašnjenja bodovi se umanjuju za ${d.percent} %, najviše 100 %.`
    : d.afterHours === 0 ? `Za kasnu predaju bodovi se umanjuju za ${d.percent} %.`
    : `Za kašnjenje dulje od ${d.afterHours} h bodovi se umanjuju za ${d.percent} %.`;

export const pointsRuleHr = {
  studentNote: "Umanjenje i ocjenu potvrđuje nastavnik.",
  settings: {
    heading: "Bodovi i kašnjenje",
    sum: "Zbroji bodove označenih razina uz ocjenjivanje",
    late: "Predloži umanjenje za kasnu predaju",
    lateHint: "Studenti pravilo vide prije predaje.",
    kind: "Način umanjenja",
    perDay: "Po svakom započetom danu",
    threshold: "Jednom, nakon praga",
    percent: "Umanjenje (%)",
    afterHours: "Prag (sati nakon roka, 0 do 720)",
    save: "Spremi",
    saved: "Spremljeno na poslužitelju.",
    failed: "Postavke nisu spremljene na poslužitelju. Pokušajte ponovno.",
    invalid: "Upišite cijele brojeve: umanjenje od 1 do 100, prag od 0 do 720.",
  },
  account: {
    heading: "Bodovi i kašnjenje",
    sum: (points: number, max: number) => `Zbroj bodova označenih razina: ${number(points)} od ${number(max)}.`,
    missing: (count: number) => `Kriterija bez oznake: ${count}.`,
    unscored: (count: number) => `Kriterija bez upisanih bodova: ${count}.`,
    late: (attempt: number, seconds: number) => `Predaja ${attempt} kasni ${hours(seconds)}.`,
    proposal: (percent: number) => `Prijedlog umanjenja: ${percent} %.`,
    after: (points: number, after: number) => `Umanjenje ${number(points)} bod., ostaje ${number(after)}.`,
    yours: "Ovo je račun, ne ocjena: ocjenu upisujete vi.",
  },
} as const;
