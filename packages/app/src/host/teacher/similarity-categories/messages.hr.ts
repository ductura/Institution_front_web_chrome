// Interface text (hr) for the similarity report by category (teacher view).
export const similarityCategoriesMessages = {
  title: "Podudaranja po kategorijama",
  note: "Podudaranje je podatak o tekstu, nije dokaz autorstva. Ne blokira predaju i ne ulazi u ocjenu.",
  empty: "U ovoj kategoriji nema podudaranja.",
  jump: "Prikaži u tekstu",
  next: "Sljedeće podudaranje",
  previous: "Prethodno podudaranje",
  categories: {
    "correctly-cited": "Ispravno citirano",
    "cited-without-quotes": "Citirano bez navodnika",
    uncited: "Necitirano",
    "own-earlier": "Vlastiti raniji rad",
  },
} as const;
