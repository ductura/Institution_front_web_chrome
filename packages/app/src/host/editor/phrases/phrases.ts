/**
 * ED-94: the prototype's "Fraze" (app.js PHRASES, with features.js putting "Prijelaz" in fifth place), word for
 * word. A phrase goes in at the caret and its first "…" stays selected, so the student writes over it at once.
 */
import type { Editor } from "@tiptap/core";

import { appChange } from "@/components/editor/origin/origin-tracker";

import { hintsHr } from "../hints/messages.hr";

export type PhraseGroup = { readonly name: string; readonly phrases: readonly string[] };

export const PHRASE_GROUPS: readonly PhraseGroup[] = [
  { name: "Uvod i cilj", phrases: ["Cilj je ovog rada …", "Rad polazi od pitanja …", "U radu se analizira …", "Rad je podijeljen na … dijela."] },
  { name: "Pregled literature", phrases: ["Prema …, …", "… ističe da …", "U literaturi se razlikuju dva pristupa: …", "Za razliku od …, … tvrdi da …"] },
  { name: "Argument", phrases: ["Iz toga proizlazi da …", "To upućuje na zaključak da …", "Ključan razlog za to jest …"] },
  { name: "Ograda", phrases: ["Međutim, …", "S druge strane, …", "Ta se tvrdnja može osporiti jer …", "Unatoč tome, …"] },
  // The same list the "Prijelaz" hint offers under "Fraze za prijelaz".
  { name: hintsHr.trans.title, phrases: hintsHr.trans.list },
  { name: "Primjer", phrases: ["Primjerice, …", "To se vidi na primjeru …", "Kao ilustracija može poslužiti …"] },
  { name: "Zaključak", phrases: ["Zaključno, …", "Analiza je pokazala da …", "Ograničenje je ovog rada …", "Otvorenim ostaje pitanje …"] },
];

export const phrasesHr = {
  title: "Vlastite fraze",
  own: "Spremi svoju frazu",
  save: "Spremi",
  notKept: "Fraza nije zapisana jer preglednik ne dopušta spremanje.",
  shortcuts: "Automatske zamjene",
  shortcut: "Kratica",
  replacement: "Umetni tekst",
  example: "Upišite kraticu i pritisnite razmaknicu. Zamjena vrijedi za vaše radove na ovom uređaju. Umetnuti tekst bilježi se odvojeno od tipkanog.",
  invalid: "Za kraticu upišite do 32 slova ili znamenke i dodajte tekst zamjene.",
  conflict: "Popis se promijenio u drugoj kartici. Provjerite osvježeni popis prije spremanja.",
  duplicate: "Ta kratica već postoji. Uredite je ili odaberite drugu.",
  add: "Dodaj zamjenu",
  update: "Spremi zamjenu",
  cancel: "Odustani",
  edit: "Uredi",
  remove: "Ukloni",
  ready: "Gotove fraze",
  intro: "Fraza se umeće na mjesto kursora, a oznaka … ostaje označena da je odmah zamijenite.",
  language: "Jezik fraza",
  languages: { hr: "Hrvatski", en: "Engleski", de: "Njemački" },
  discipline: "Struka",
  general: "Opće fraze",
  groups: "Skupine fraza",
  close: "Zatvori",
} as const;

/**
 * ED-NOV-12: phrases by discipline and language (en, de) next to the Croatian list, and a static list of common
 * language traps. The codes are those of the `lang` mark
 * (ED-FAK val 4): a BCP-47 tag such as "en-GB" or "de-AT". Neutral sentence frames, written by hand.
 */
export type PhraseLanguage = "hr" | "en" | "de";
type ForeignLanguage = Exclude<PhraseLanguage, "hr">;

export const DISCIPLINES = [
  { id: "social", name: "Društvene znanosti" },
  { id: "humanities", name: "Humanističke znanosti" },
  { id: "technical", name: "Tehničke i prirodne znanosti" },
  { id: "biomedical", name: "Biomedicina i zdravstvo" },
] as const;

export type Discipline = (typeof DISCIPLINES)[number]["id"];

const GENERAL_PHRASES: Record<ForeignLanguage, readonly PhraseGroup[]> = {
  en: [
    { name: "Uvod i cilj", phrases: ["The aim of this paper is to …", "This study addresses the question of …", "This paper examines …", "The paper is organised into … sections."] },
    { name: "Pregled literature", phrases: ["According to …, …", "… argues that …", "The literature distinguishes between two approaches: …", "Unlike …, … maintains that …"] },
    { name: "Argument", phrases: ["It follows that …", "This suggests that …", "A key reason for this is …"] },
    { name: "Ograda", phrases: ["However, …", "On the other hand, …", "This claim can be challenged because …", "Nevertheless, …"] },
    { name: "Prijelaz", phrases: ["Furthermore, …", "In addition, …", "Turning to …, …", "Having discussed …, we now consider …"] },
    { name: "Primjer", phrases: ["For example, …", "This can be seen in the case of …", "… serves as an illustration."] },
    { name: "Zaključak", phrases: ["In conclusion, …", "The analysis has shown that …", "One limitation of this study is …", "It remains an open question whether …"] },
  ],
  de: [
    { name: "Uvod i cilj", phrases: ["Ziel dieser Arbeit ist es, …", "Die Arbeit geht der Frage nach, …", "In dieser Arbeit wird … untersucht.", "Die Arbeit ist in … Kapitel gegliedert."] },
    { name: "Pregled literature", phrases: ["Laut … ist …", "… vertritt die Auffassung, dass …", "In der Forschung werden zwei Ansätze unterschieden: …", "Im Gegensatz zu … geht … davon aus, dass …"] },
    { name: "Argument", phrases: ["Daraus folgt, dass …", "Dies deutet darauf hin, dass …", "Ein wesentlicher Grund dafür ist …"] },
    { name: "Ograda", phrases: ["Allerdings …", "Andererseits …", "Gegen diese Annahme spricht, dass …", "Dennoch …"] },
    { name: "Prijelaz", phrases: ["Darüber hinaus …", "Außerdem …", "Im Folgenden wird … behandelt.", "Nachdem … dargestellt wurde, …"] },
    { name: "Primjer", phrases: ["Zum Beispiel …", "Dies zeigt sich am Beispiel von …", "Zur Veranschaulichung dient …"] },
    { name: "Zaključak", phrases: ["Zusammenfassend lässt sich sagen, dass …", "Die Analyse hat gezeigt, dass …", "Eine Einschränkung dieser Arbeit ist …", "Offen bleibt die Frage, ob …"] },
  ],
};

const DISCIPLINE_PHRASES: Record<ForeignLanguage, Record<Discipline, PhraseGroup>> = {
  en: {
    social: { name: "Društvene znanosti", phrases: ["The sample consisted of … participants.", "Data were collected by means of …", "Respondents reported that …", "These findings cannot be generalised to …"] },
    humanities: { name: "Humanističke znanosti", phrases: ["This reading of … suggests that …", "The passage can be interpreted as …", "In the historical context of …, …", "The concept of … is understood here as …"] },
    technical: { name: "Tehničke i prirodne znanosti", phrases: ["The system was designed to …", "Measurements were carried out using …", "As shown in Figure …, …", "The results agree with the model within …"] },
    biomedical: { name: "Biomedicina i zdravstvo", phrases: ["Patients were included if …", "The primary outcome was …", "The difference was statistically significant (p = …).", "Ethical approval was granted by …"] },
  },
  de: {
    social: { name: "Društvene znanosti", phrases: ["Die Stichprobe umfasste … Personen.", "Die Daten wurden mithilfe von … erhoben.", "Die Befragten gaben an, dass …", "Die Ergebnisse lassen sich nicht auf … übertragen."] },
    humanities: { name: "Humanističke znanosti", phrases: ["Diese Lesart von … legt nahe, dass …", "Die Textstelle lässt sich als … deuten.", "Im historischen Kontext von … erscheint …", "Der Begriff … wird hier verstanden als …"] },
    technical: { name: "Tehničke i prirodne znanosti", phrases: ["Das System wurde entwickelt, um …", "Die Messungen wurden mit … durchgeführt.", "Wie in Abbildung … dargestellt, …", "Die Ergebnisse stimmen innerhalb von … mit dem Modell überein."] },
    biomedical: { name: "Biomedicina i zdravstvo", phrases: ["Eingeschlossen wurden Patientinnen und Patienten, die …", "Der primäre Endpunkt war …", "Der Unterschied war statistisch signifikant (p = …).", "Das Ethikvotum wurde von … erteilt."] },
  },
};

export type LanguageTrap = { readonly trap: string; readonly advice: string };

export const LANGUAGE_TRAPS: Record<ForeignLanguage, readonly LanguageTrap[]> = {
  en: [
    { trap: "actual / aktualan", advice: "„actual” znači stvaran; za aktualan napišite „current”." },
    { trap: "eventually / eventualno", advice: "„eventually” znači na kraju; za eventualno napišite „possibly”." },
    { trap: "sensible / osjetljiv", advice: "„sensible” znači razuman; za osjetljiv napišite „sensitive”." },
    { trap: "control / kontrolirati", advice: "Kad mislite provjeriti, napišite „check” ili „verify”; „control” znači upravljati." },
    { trap: "informations, researches", advice: "„information” i „research” u pravilu nemaju množinu." },
    { trap: "a, an, the", advice: "Hrvatski nema članove: provjerite ih uz svaku imenicu u jednini." },
    { trap: "since / for", advice: "„since” uz početni trenutak, „for” uz trajanje." },
    { trap: "zarez i točka u brojevima", advice: "Decimale se odvajaju točkom, a tisuće zarezom: 1,250.5." },
  ],
  de: [
    { trap: "bekommen", advice: "„bekommen” znači dobiti; za postati napišite „werden”." },
    { trap: "eventuell", advice: "„eventuell” znači možda; za na kraju napišite „schließlich”." },
    { trap: "Gymnasium", advice: "„das Gymnasium” je gimnazija, a ne sportska dvorana („die Turnhalle”)." },
    { trap: "seit / vor", advice: "„seit” za ono što još traje, „vor” za ono što je prošlo." },
    { trap: "glagol u zavisnoj rečenici", advice: "Uz „dass”, „weil” i „ob” glagolski oblik u pravilu dolazi na kraj rečenice." },
    { trap: "velika slova", advice: "Sve se imenice pišu velikim početnim slovom." },
    { trap: "zarez i točka u brojevima", advice: "Decimale se odvajaju zarezom, kao u hrvatskom: 1.250,5." },
  ],
};

export const languageTrapsHr = { title: "Česte jezične zamke" } as const;

/** The list a `lang` tag asks for. Anything but English and German, or no tag, keeps the Croatian one. */
export function phraseLanguage(tag: string | null | undefined): PhraseLanguage {
  const primary = tag?.trim().split(/[-_]/u)[0]?.toLowerCase();
  return primary === "en" || primary === "de" ? primary : "hr";
}

/** The groups for a language; a known discipline adds its own group after the general ones (en, de only). */
export function phraseGroupsFor(tag: string | null | undefined, discipline?: string | null): readonly PhraseGroup[] {
  const language = phraseLanguage(tag);
  if (language === "hr") return PHRASE_GROUPS;
  const general = GENERAL_PHRASES[language];
  const known = DISCIPLINES.find((d) => d.id === discipline);
  return known ? [...general, DISCIPLINE_PHRASES[language][known.id]] : general;
}

/** The traps to remind of while writing in `tag`; none for Croatian or a language without a list. */
export function languageTrapsFor(tag: string | null | undefined): readonly LanguageTrap[] {
  const language = phraseLanguage(tag);
  return language === "hr" ? [] : LANGUAGE_TRAPS[language];
}

/** Where the writer's own phrases are kept on the device: one list for all works. */
export const OWN_PHRASES = { kind: "phrases", scope: "all-works" } as const;

/** One line without spaces at its ends: what the field offers and what is kept. */
export const ownPhraseFrom = (text: string): string => text.replace(/\s+/gu, " ").trim();

export function parseOwnPhrases(raw: unknown): readonly string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === "string").map(ownPhraseFrom).filter((x) => x !== ""))];
}

/** The list with `text` at its end; the same list when there is nothing new to keep. */
export function addOwnPhrase(own: readonly string[], text: string): readonly string[] {
  const phrase = ownPhraseFrom(text);
  return phrase === "" || own.includes(phrase) ? own : [...own, phrase];
}

const offered = new Set([
  ...PHRASE_GROUPS, ...GENERAL_PHRASES.en, ...GENERAL_PHRASES.de,
  ...Object.values(DISCIPLINE_PHRASES.en), ...Object.values(DISCIPLINE_PHRASES.de),
].flatMap((group) => group.phrases));

/** Puts `phrase` in place of the selection (a space before it when the text runs on) and selects its first "…". */
export function insertPhrase(editor: Editor, phrase: string): boolean {
  if (editor.isDestroyed || !editor.isEditable) return false;
  const { from, to } = editor.state.selection;
  const before = from > 1 ? editor.state.doc.textBetween(from - 1, from, "\n", "\n") : "";
  const text = before && !/\s/u.test(before) ? ` ${phrase}` : phrase;
  // A phrase of the application's list keeps no kind of origin (ORIG-VRSTA-WEB). The writer's own phrase comes from the
  // device's storage, where any text could be put, so it stays `unknown_input`, as a stashed text does.
  const chain = editor.chain();
  if (offered.has(phrase)) chain.command(appChange());
  if (!chain.focus().insertContentAt({ from, to }, text).run()) return false;
  const at = text.indexOf("…");
  if (at >= 0) editor.commands.setTextSelection({ from: from + at, to: from + at + 1 });
  return true;
}
