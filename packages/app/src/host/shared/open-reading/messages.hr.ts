/** The facts of a record that people stop at. Each has several ordinary explanations, and the record cannot choose between them. */
export type OpenFact = "paste" | "import" | "assistant";

type Reading = {
  /** What the record holds and what it does not. */
  readonly limit: string;
  /** In no order of likelihood: the list says so itself. */
  readonly explanations: readonly string[];
  readonly questions: readonly string[];
};

export const openReadingMessages = {
  title: "Za razgovor o ovom mjestu",
  explanations: "Moguća objašnjenja",
  order: "Ovo su samo primjeri. Redoslijed ne znači da je neko objašnjenje izglednije od drugih.",
  questions: "Pitanja za razgovor",
  facts: {
    paste: {
      limit: "Zapis pokazuje da je tekst zalijepljen. Samo lijepljenje ne otkriva tko ga je napisao.",
      explanations: ["Vlastiti tekst pisan u drugom programu", "Dio ovog rada premješten s drugog mjesta", "Citat ili podatak iz izvora", "Vlastite bilješke ili dio ranijeg rada"],
      questions: ["Gdje je ovaj dio nastao prije nego što je došao u rad?", "Kako ste ga uklopili u rad?"],
    },
    import: {
      limit: "Zapis pokazuje da je tekst uvezen. Iz uvoza se ne vidi kako je nastao.",
      explanations: ["Rad je započet u drugom programu", "Datoteka je dorađena s mentorom ili lektorom", "Uvezena je vlastita ranija verzija"],
      questions: ["U čemu ste pisali prije uvoza?", "Kako ste odabrali što ćete uvesti?"],
    },
    assistant: {
      limit: "Zapis pokazuje da je tekst prenesen iz AI pomoćnika. Iz prijenosa se ne vidi zašto je pomoćnik korišten.",
      explanations: ["Prenesen je prijedlog naslova", "Prenesen je prijedlog koji je student poslije preradio", "Prenesen je prijevod ili jezični ispravak vlastite rečenice"],
      questions: ["Što ste tražili od pomoćnika?", "Što ste od prijedloga zadržali, a što ne?"],
    },
  } satisfies Record<OpenFact, Reading>,
} as const;
