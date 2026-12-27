import { countHr, wordsHr } from "@/lib/i18n/hr";

export const workMapHr = {
  title: "Karta rada",
  back: "Natrag na stranice",
  hint: "Odaberite blok za skok na odlomak. Ispuna pokazuje broj riječi u odnosu na najdulji prikazani odlomak.",
  empty: "Nema odlomaka za prikaz.",
  untitled: "Poglavlje bez naslova",
  start: "Tekst bez naslova",
  blank: "Prazan odlomak",
  summary: (n: number) => countHr(n, "odlomak", "odlomka", "odlomaka"),
  label: (n: number, words: number) => `Odlomak ${n} · ${wordsHr(words)}`,
};
