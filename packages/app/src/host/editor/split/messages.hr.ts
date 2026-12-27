// ED-POB-71: the second view of the same work, read only, beside the place of writing.
export const splitHr = {
  menu: "Drugi dio rada",
  menuHint: "samo za čitanje",
  title: "Drugi dio rada",
  readOnly: "Samo za čitanje. Pišete i poveznice otvarate u glavnom tekstu.",
  pick: "Dio rada",
  start: "Početak rada",
  untitled: "Bez naslova",
  empty: "Rad još nema naslova, pa se prikazuje cijeli tekst.",
  text: "Drugi dio rada, tekst samo za čitanje",
  close: "Zatvori drugi dio rada",
  footnote: (number: number | string, text: string) => `Fusnota ${number}: ${text}`,
} as const;
