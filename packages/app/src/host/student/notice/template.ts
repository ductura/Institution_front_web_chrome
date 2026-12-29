// RIT-1 (D-338): the text about recording by the version of the notice template the server sent. The acknowledgment's
// fingerprint names that version, so each version keeps its own words: a changed text is a new version, never an edit.
import type { NoticeTemplateVersion } from "../../../../../../src/components/student/obavijest/notice-fingerprint.ts";
import { studentHostHr } from "../i18n/messages.hr.ts";

const two = studentHostHr.student;

export type NoticeTemplate = {
  /** The lists, in the order on screen. */
  readonly recorded: readonly string[];
  readonly notRecorded: readonly string[];
  readonly teacher: readonly string[];
  readonly noVerdict: string;
  readonly retention: string;
};

/** What version 3 says otherwise: the gaps are recorded, figures are computed from the record, and the student sees them too. */
const three = {
  live: two.recorded.live.replace("To će služiti samo prikazu uživo i reprodukciji.", "To će služiti prikazu uživo, reprodukciji i brojkama o nastanku rada."),
  gaps: "Razmaci između unosa u milisekundama, bez podatka o tome koja je tipka pritisnuta. Bilježenje razmaka može isključiti nastavnik ili fakultet; tada se ne prikazuju ni pauze, brzina i ritam.",
  figures: "Iz zapisa se računaju sesije pisanja, njihovo trajanje, pauze između njih, dodane riječi te brzina i ritam pisanja. Nova sesija počinje nakon prekida dužeg od praga koji postavlja fakultet.",
  inputs: "Koja je tipka pritisnuta i koliko je držana. Reprodukcija neće preskakati ni isticati stanke.",
  device: "IP adresa i podaci o uređaju uz Vaš rad. Za popis Vaših prijava pamte se samo vrsta preglednika i sustava.",
  purpose: "Prikaz uživo, reprodukcija i brojke o nastanku rada služit će praćenju nastanka rada i komentarima, nikad ocjeni ni rangiranju.",
  sameFigures: "Sesije, pauze, brzinu i ritam pisanja. Vi i nastavnik vidite iste brojke. One ne govore ništa o autorstvu ni o trudu.",
  // D-342. The notice does not say whether the work is shared, and a team can be formed after the confirmation: hence "ako".
  team: "Ako je rad zajednički, svi članovi tima vide cijelu njegovu reprodukciju: tko je što napisao, ritam pisanja i obrisani tekst. Vidi je i član koji se timu pridruži kasnije.",
  rhythmKept: "Ritam se čuva uz rad i briše zajedno s njim.",
} as const;

const { noVerdict, ...seenInTwo } = two.teacher;
const { state, replay, history, workingNotes, rubric, workingGrade } = two.teacher;

const TEMPLATES: Readonly<Record<Exclude<NoticeTemplateVersion, 4>, NoticeTemplate>> = {
  2: {
    recorded: Object.values(two.recorded), notRecorded: Object.values(two.notRecorded), teacher: Object.values(seenInTwo),
    noVerdict, retention: two.retention,
  },
  3: {
    recorded: [two.recorded.steps, three.live, three.gaps, three.figures, two.recorded.chain, two.recorded.versions],
    notRecorded: [three.inputs, two.notRecorded.outside, three.device],
    teacher: [state, replay, three.team, three.sameFigures, three.purpose, history, workingNotes, rubric, workingGrade],
    noVerdict, retention: `${two.retention} ${three.rhythmKept}`,
  },
};

// D-342. Neither presence nor cursors are available in this release.
const four: NoticeTemplate = {
  ...TEMPLATES[3],
  teacher: TEMPLATES[3].teacher.map(line => line === three.team
    ? "Ako je rad zajednički, nastavnik i svi sadašnji članovi tima vide cijelu reprodukciju rada, uključujući obrisani tekst i ritam pisanja kad se bilježi. Član koji se pridruži kasnije vidi i promjene prije svojeg ulaska. Uz promjene se vidi tko ih je poslao. To ne dokazuje tko je osmislio tekst."
    : line),
};

export const noticeTemplate = (version: NoticeTemplateVersion): NoticeTemplate => version === 4 ? four : TEMPLATES[version];
