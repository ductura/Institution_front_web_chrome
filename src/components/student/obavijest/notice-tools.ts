// FAK-10 (D-340): what the notice says about the use of tools, by the version of the notice template. The student confirms
// these words too, and the fingerprint names only the template's number, so a changed text is a new version, never an edit.
// Version 2 quotes one faculty's rule to every student; version 3 quotes none, until that faculty's own record is shown.
// assignment-notice-copy.test.ts pins both.
import type { AI_PURPOSES } from "../../teacher/assignment-create.ts";
import type { NoticeTemplateVersion } from "./notice-fingerprint.ts";

export type NoticeTools = {
  readonly heading: string;
  readonly allowed: string;
  readonly banned: string;
  /** Shown instead of the list when the assignment allows no use. */
  readonly noTools: string;
  readonly purposes: Readonly<Record<(typeof AI_PURPOSES)[number], string>>;
  /** Under the allowed uses. */
  readonly conditions: readonly string[];
  /** Uses the template itself lists as not allowed, after the teacher's. */
  readonly alwaysBanned: readonly string[];
  /** The titles of the folded faculty rule; null when the template shows none. */
  readonly faculty: { readonly summary: string; readonly allowed: string; readonly banned: string } | null;
  /** The last line: where the text comes from, or that the faculty's text is not entered. */
  readonly source: string;
};

const same = {
  allowed: "Dopušteno u ovom zadatku",
  banned: "Nije dopušteno",
  noTools: "U ovom zadatku uporaba alata generativne umjetne inteligencije nije dopuštena.",
} as const;

const TOOLS: Readonly<Record<Exclude<NoticeTemplateVersion, 4>, NoticeTools>> = {
  2: {
    ...same,
    heading: "Uporaba alata u ovom zadatku (FPZG čl. 8)",
    purposes: {
      formatting: "korištenje za formatiranje vlastitih pisanih radova;",
      proofreading: "korištenje za lektoriranje i jezičnu provjeru vlastitih pisanih radova;",
      literature_search: "pronalaženje znanstvene i stručne literature (stavak 1, treća natuknica)",
      transcription: "transkribiranje intervjua te audiozapisa ili videozapisa, uz obveznu provjeru točnosti transkribiranog sadržaja i brigu o zaštiti osobnih podataka;",
      translation: "prevođenje sa stranih jezika na hrvatski jezik ili s hrvatskog jezika na strani jezik, uz obveznu provjeru značenja i terminologije.",
    },
    conditions: [
      "2) U svim navedenim slučajevima, konačni sadržaj mora proizaći iz individualnog promišljanja i rada studenta.",
    ],
    alwaysBanned: [
      "generiranje dijelova ili cijelih usmenih izlaganja, podnesaka, eseja, seminarskih, završnih ili diplomskih radova;",
      "generiranje dijelova ili cijelih medijskih sadržaja, osim ako to nastavnik nije izričito zadao kao dio studentskog zadatka i samo u onom obliku u kojemu je to eksplicitno zadao;",
      "generiranje i kodiranje kvalitativnih i kvantitativnih podataka, osim ako to nastavnik nije izričito zadao kao dio studentskog zadatka i samo u onom obliku u kojemu je to eksplicitno zadao;",
      "korištenje GenUI-ja za savladavanje i rješavanje ocjenskih problemskih i analitičkih zadataka, osim ako to nastavnik nije izričito zadao kao dio studentskog zadatka i samo u onom obliku u kojemu je to eksplicitno zadao;",
      "preuzimanje argumenata, interpretacija ili zaključaka;",
      "prikazivanje sadržaja generiranog GenUI-jem u pisanim radovima, usmenim izlaganjima i drugim oblicima radova i njihovo iznošenje kao svojih radova;",
      "korištenje neprovjerenih izvora, citata ili empirijskih podataka koji su nastali GenUI-jem te su dijelom ili u potpunosti izmišljeni;",
      "korištenje GenUI-ja tijekom ispita ili provjera znanja ako to nije izrijekom dopušteno i samo u onom obliku u kojemu je to eksplicitno dopušteno;",
      "izrada sažetaka i vlastitih bilješki bez čitanja radova iz kojih se bilješke rade;",
      "generiranje ideja za studentske radove bez aktivnog sudjelovanja studenta u razvoju argumentacije.",
    ],
    faculty: {
      summary: "Pravilo fakulteta (FPZG čl. 8)",
      allowed: "Dopušteno pravilom fakulteta",
      banned: "Nije dopušteno pravilom fakulteta",
    },
    source: "Izvor: Smjernice za uporabu generativne umjetne inteligencije u nastavi i izradi studentskih radova, Fakultetsko vijeće FPZG-a, 21. 5. 2026., članak 8. Treća natuknica stavka 1 skraćena je, a stavak 3 nije prikazan; puni tekst je u Smjernicama.",
  },
  3: {
    ...same,
    heading: "Uporaba alata u ovom zadatku",
    purposes: {
      formatting: "formatiranje vlastitih pisanih radova",
      proofreading: "lektoriranje i jezična provjera vlastitih pisanih radova",
      literature_search: "pronalaženje znanstvene i stručne literature",
      transcription: "transkribiranje intervjua, audiozapisa i videozapisa",
      translation: "prevođenje na hrvatski jezik i s hrvatskog jezika",
    },
    conditions: [],
    alwaysBanned: [],
    faculty: null,
    source: "Za Vaš fakultet ovdje nije upisan tekst pravila o uporabi umjetne inteligencije. Vrijedi ono što odredi nastavnik.",
  },
};

export const noticeTools = (version: NoticeTemplateVersion): NoticeTools => TOOLS[version === 4 ? 3 : version];
