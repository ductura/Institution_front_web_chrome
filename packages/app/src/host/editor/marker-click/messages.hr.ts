// ED-POB-97: the words of the windows a heading number, a list marker or a box name opens.
export const markerClickHr = {
  headingTitle: "Razina naslova",
  listTitle: "Vrsta popisa",
  bulletList: "Popis s oznakama",
  numberedList: "Numerirani popis",
  plain: "Običan tekst",
  cancel: "Odustani",
  boxName: (kind: string) => `${kind} ▾`,
  boxLabel: (kind: string) => `Vrsta okvira: ${kind}`,
};
