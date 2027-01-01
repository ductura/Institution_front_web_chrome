/** ED-NOV-16: which types of sources the assignment allows. Only a warning, never a block. */
export const sourceRuleHr = {
  title: (n: number) => `Vrsta izvora izvan uputa (${n})`,
  allowed: (types: string) => `Upute zadatka dopuštaju: ${types}.`,
  teacherNote: (note: string) => `Nastavnik: ${note}`,
  source: (date: string | null) => date === null ? "Izvor pravila: upute zadatka." : `Izvor pravila: upute zadatka od ${date}`,
  notBlocking: "Ovo je upozorenje. Rad možete pisati i predati.",
  types: {
    book: "knjiga", article: "članak", chapter: "poglavlje", web: "mrežni izvor", thesis: "kvalifikacijski rad",
    legislation: "propis", caseLaw: "sudska praksa", archival: "arhivsko gradivo", standard: "norma", patent: "patent",
    dataset: "skup podataka", software: "računalni program", interview: "intervju", artwork: "umjetničko djelo",
    audiovisual: "audiovizualno djelo",
  },
} as const;
