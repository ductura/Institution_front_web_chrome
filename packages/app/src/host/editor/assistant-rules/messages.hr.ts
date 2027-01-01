// ED-09 (NF2-P9): "Pravila za ovaj zadatak" under the Asistent card. Texts of the prototype's
// nf2.js aiCard (POL, NOTICE.purposes and the closing lines); the policy and the purposes come
// from the assignment's published notice (`student.notice.get`), nothing is invented here.
import { countHr } from "@/lib/i18n/hr";

export const assistantRulesHr = {
  instructionTime: (minutes: number) => `Procijenjeno vrijeme čitanja uputa – ${countHr(minutes, "minuta", "minute", "minuta")}`,
  writingHours: (from: number, to: number) => `Pisanje – okvirno ${from === to ? "" : `${from}–`}${countHr(to, "sat", "sata", "sati")}`,
  writingHoursNote: "Gruba procjena iz zadanog opsega i vrste zadatka, bez čitanja literature i istraživanja. Vaš tempo može biti drukčiji.",
  title: "Pravila za ovaj zadatak",
  /** The row of the Pomoćnik panel that opens the rules window. */
  entrySmall: "Što je dopušteno i izjava o alatima",
  close: "Zatvori",
  loading: "Učitavam pravila zadatka…",
  unavailable: "Pravila zadatka trenutačno se ne mogu učitati. Vrijede pravila iz obavijesti zadatka.",
  policyLabel: "Umjetna inteligencija",
  policy: {
    prohibited: "Alati nisu dopušteni.",
    partially_allowed: "Alati su djelomično dopušteni.",
    encouraged: "Alati su dopušteni.",
  },
  none: "Nijedna svrha nije dopuštena.",
  purposes: {
    formatting: "formatiranje",
    proofreading: "lektura i jezična provjera",
    literature_search: "traženje literature",
    transcription: "transkripcija",
    translation: "prijevod",
  },
  exampleTitle: "Primjer izjave",
  exampleNote: "U svojoj izjavi navedite samo ono što odgovara vašem radu.",
  examples: {
    prohibited: "Izjavljujem da je rad nastao bez uporabe alata generativne umjetne inteligencije.",
    partially_allowed: (use: string) => `Pri izradi rada alat [naziv alata] koristim samo za ${use}.`,
    encouraged: (use: string) => `Pri izradi rada koristim alat [naziv alata] za ${use}. Rezultat provjeravam prije uporabe.`,
  },
  exampleUses: {
    formatting: "oblikovanje naslova i podnaslova",
    proofreading: "provjeru pravopisa u završnoj verziji teksta",
    literature_search: "traženje literature pri odabiru teme",
    transcription: "prijepis snimke razgovora prije analize",
    translation: "prijevod sažetka na engleski jezik",
  },
  allowed: "dopušteno",
  notAllowed: "nije dopušteno",
  outside: "Alate koje koristite izvan Ducture navedite u izjavi pri predaji.",
  readNotice: "Ponovno otvori obavijest zadatka",
  declaration: "Izjava o korištenju alata",
  editDeclaration: "Uredi izjavu",
} as const;
