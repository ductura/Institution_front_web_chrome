import { pluralHr } from "@/lib/i18n/hr";

export const narrowingMessages = {
  open: "Pronađi trenutak promjene",
  intro: "Zapamtite što tražite u odlomku. Za svako stanje odgovorite je li to već tu.",
  state: (index: number) => `Odlomak nakon promjene ${index}`,
  none: "Odlomak je tada bio prazan.",
  yes: "Već je tu",
  no: "Još nije tu",
  left: (n: number) => (n === 1 ? "Ovo je zadnje pitanje." : `Još najviše ${n} ${pluralHr(n, "pitanje", "pitanja", "pitanja")}.`),
  found: (index: number) => `Pojavilo se u promjeni ${index}.`,
  gap: "Neposredno prije ove promjene u zapisu je prekid, pa se točan trenutak ne vidi.",
  more: "Ako je isto dolazilo i nestajalo više puta, ovo je jedan od tih trenutaka.",
  again: "Traži ponovno",
} as const;
