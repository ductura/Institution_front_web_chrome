// ED-NOV-19: texts of the book review header and of the long block quote warning.
export const quoteBlocksHr = {
  reviewHeader: "Zaglavlje prikaza knjige",
  reviewFields: ["Autor: [? ime i prezime]", "Naslov: [? naslov knjige]", "Izdavač: [? mjesto i izdavač]", "Godina: [? godina izdanja]", "Broj stranica: [broj]"],
  reviewDone: "Zaglavlje prikaza je umetnuto. Dopunite polja u uglatim zagradama.",
  tooLong: (limit: number) => `Blok-citat je dulji od preporučenih ${limit} riječi. Skratite ga ili prepričajte dio.`,
} as const;
