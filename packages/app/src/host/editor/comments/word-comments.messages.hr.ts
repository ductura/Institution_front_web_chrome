export const wordCommentsHr = {
  title: "Komentari iz Worda",
  open: (open: number, all: number) => `Neriješeno: ${open} od ${all}. Vidiš ih samo ti, na ovom uređaju, i ne predaju se.`,
  done: "Riješeno",
  unsaved: "Ovaj preglednik nije mogao spremiti oznaku.",
  jump: "Pokaži mjesto",
  lost: "To mjesto više nije u tekstu.",
  shortened: "Komentar je skraćen. Cijeli je u tvojoj datoteci.",
  unread: {
    empty: (count: number) => `Praznih komentara koji nisu preuzeti: ${count}.`,
    limit: (count: number) => `Komentara preko ograničenja koji nisu preuzeti: ${count}.`,
    reply: (count: number) => `Odgovora na komentare koji nisu preuzeti: ${count}.`,
    resolved: (count: number) => `Komentara već riješenih u Wordu koji nisu preuzeti: ${count}.`,
  },
};
