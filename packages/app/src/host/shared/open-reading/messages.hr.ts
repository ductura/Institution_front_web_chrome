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
  scope: "Oznaka se odnosi na cijeli odlomak samo ako je sav njegov tekst dodan ovom promjenom. Iz nje se ne vidi kako su uneseni dijelovi dodani prije ili poslije.",
  explanations: "Moguća objašnjenja",
  order: "Ovo su samo primjeri. Redoslijed ne znači da je neko objašnjenje izglednije od drugih.",
  guidance: "Objašnjenja se mogu preklapati, a možda nijedno ne odgovara. Ako razgovor ne razjasni razlog, ostavite ga otvorenim.",
  questions: "Pitanja za razgovor",
  facts: {
    paste: {
      limit: "Dodani tekst označen je kao zalijepljen. Samo lijepljenje ne otkriva tko ga je napisao.",
      explanations: ["Vlastiti tekst pisan u drugom programu", "Dio ovog rada premješten s drugog mjesta", "Citat ili podatak iz izvora", "Vlastite bilješke ili dio ranijeg rada"],
      questions: ["Gdje je ovaj dio nastao prije nego što je došao u rad?", "Kako se ovaj dio povezuje s ostatkom rada?"],
    },
    import: {
      limit: "Dodani tekst označen je kao uvezen. Iz uvoza se ne vidi kako je nastao.",
      explanations: ["Rad je započet u drugom programu", "Datoteka je dorađena s mentorom ili lektorom", "Uvezena je vlastita ranija verzija"],
      questions: ["Kako je nastala datoteka prije uvoza?", "Što je iz nje preneseno u rad?"],
    },
    assistant: {
      limit: "Dodani tekst označen je kao prenesen iz AI pomoćnika. Iz prijenosa se ne vidi zašto je pomoćnik korišten.",
      explanations: ["Prenesen je prijedlog naslova", "Prenesen je prijedlog koji je student poslije preradio", "Prenesen je prijevod ili jezični ispravak vlastite rečenice"],
      questions: ["Kako je došlo do prijenosa iz pomoćnika?", "Što se s prenesenim tekstom dogodilo poslije?"],
    },
  } satisfies Record<OpenFact, Reading>,
} as const;
