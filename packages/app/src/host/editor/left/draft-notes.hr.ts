export const draftNotesHr = {
  strategy: {
    title: "Kako ću pisati",
    label: "Bilješka o strategiji pisanja",
    hint: "Zapišite prije nacrta kako ćete pisati. Ne ocjenjuje se i ostaje u ovom pregledniku.",
  },
  log: {
    title: "Dnevnik odluka",
    label: "Što ste promijenili i zašto",
    hint: "Na primjer promjena strukture ili metode. Nije obvezno i ostaje u ovom pregledniku.",
    add: "Dodaj odluku",
    remove: (date: string, text: string) => `Ukloni odluku od ${date}: ${text.slice(0, 40)}`,
  },
};
