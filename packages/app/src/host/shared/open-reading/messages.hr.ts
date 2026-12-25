/** The facts of a record that people stop at. Each has several ordinary explanations, and the record cannot choose between them. */
export type OpenFact = "paste" | "import" | "assistant" | "keyless" | "unobserved" | "gap";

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
  order: "Popis nije potpun, a redoslijed ne znači ništa. Dok student ne kaže što je bilo, sva ostaju otvorena.",
  questions: "Pitanja za razgovor",
  facts: {
    paste: {
      limit: "Zapis pokazuje da je tekst zalijepljen. Ne pokazuje odakle je ni tko ga je napisao.",
      explanations: ["Vlastiti tekst pisan u drugom programu ili na papiru", "Dio ovog rada premješten s drugog mjesta", "Citat ili podatak iz izvora", "Vlastite bilješke ili dio ranijeg rada"],
      questions: ["Gdje je ovaj dio nastao prije nego što je došao u rad?", "Što ste u njemu poslije promijenili i zašto?"],
    },
    import: {
      limit: "Zapis pokazuje da je tekst uvezen iz datoteke. Kako je datoteka nastala, ne pokazuje.",
      explanations: ["Rad je započet u drugom programu", "Datoteka je dorađena s mentorom ili lektorom", "Uvezena je vlastita ranija verzija"],
      questions: ["U čemu ste pisali prije uvoza?", "Imate li ranije verzije te datoteke?"],
    },
    assistant: {
      limit: "Zapis pokazuje da je tekst prenesen iz AI pomoćnika. Je li to dopušteno, kažu pravila zadatka.",
      explanations: ["Pomoć je dopuštena i navedena u izjavi", "Prenesen je prijedlog koji je student poslije preradio", "Prenesen je prijevod ili jezični ispravak vlastite rečenice"],
      questions: ["Što ste tražili od pomoćnika?", "Što ste od prijedloga zadržali, a što ne?"],
    },
    keyless: {
      limit: "Zapis pokazuje da tekst nije unesen tipku po tipku. Ne pokazuje kojim je pomagalom unesen.",
      explanations: ["Diktiranje", "Pisanje rukom ili prijedlozi tipkovnice na mobitelu", "Pomoćna tehnologija", "Ispravak pravopisa u pregledniku"],
      questions: ["Kako najčešće unosite tekst?"],
    },
    unobserved: {
      limit: "Zapis ne zna kako je ova promjena nastala.",
      explanations: ["Vraćena promjena ili poništavanje", "Radnja same aplikacije", "Dodatak u pregledniku"],
      questions: ["Sjećate li se što ste ovdje radili?"],
    },
    gap: {
      limit: "Prije ove promjene dio zapisa nedostaje. Što se tada događalo, nije poznato.",
      explanations: ["Rad bez veze s internetom", "Zatvoren preglednik ili ispražnjena baterija", "Rad na drugom uređaju ili u drugom programu"],
      questions: ["Gdje ste i na čemu tada radili?"],
    },
  } satisfies Record<OpenFact, Reading>,
} as const;
