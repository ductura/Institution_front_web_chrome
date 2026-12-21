// STE-NOV-1: the words of the student's Poruke.
import { hrCount } from "@ductura/ui";

export const conversationsHr = {
  title: "Poruke",
  you: "Vi",
  someone: "Sudionik",
  others: (n: number) => `još ${n} sudionika`,
  newConversation: "Nova poruka",
  to: "Kome",
  write: "Poruka",
  send: "Pošalji",
  empty: "Još nemate poruka.",
  unread: (n: number) => hrCount(n, ["nepročitana", "nepročitane", "nepročitanih"]),
  more: "Starije poruke",
  noContacts: "Kad se upišete u kolegij, ovdje ćete moći pisati njegovim nastavnicima.",
  problem: {
    empty: "Upišite poruku.",
    tooLong: "Poruka je preduga; najviše 4000 znakova.",
    unreadable: "Poruka sadrži znak koji se ne može poslati.",
  },
  refused: { invalid: "Poslužitelj nije prihvatio poruku.", tooMany: "Poslali ste mnogo poruka zaredom. Pokušajte malo kasnije." },
  unavailable: "Poruke se zasad ne mogu učitati.",
  notFound: "Ovaj razgovor nije dostupan.",
  signedOut: "Sesija je istekla. Prijavite se ponovno.",
} as const;
