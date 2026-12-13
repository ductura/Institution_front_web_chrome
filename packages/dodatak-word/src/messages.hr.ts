/**
 * PROC-DODATAK-WORD: texts of the Ductura task pane in Word, in Croatian. The pane shows these when Word speaks
 * Croatian (Office.context.displayLanguage), else messages.en.ts with the same keys (parity test). This file is
 * read by the forbidden terms scanner and tekst-lint. {n} is the only placeholder.
 */
export const dodatakWordHr = {
  title: "Ductura",
  loading: "Učitavanje ploče…",
  notWordTitle: "Ova ploča radi samo u Wordu",
  notWordBody: "Otvorite je u Wordu (Windows, Mac ili web), gumbom Ductura na kartici Polazno.",
  recording: "Ductura bilježi ovaj dokument",
  recordingDetail: "Šalje se samo tekst ovog dokumenta: odmah nakon povezivanja i svake dvije minute dok se tekst mijenja.",
  waiting: "Slanje čeka vezu s Ducturom. Pokušat ćemo ponovno za pola minute.",
  tooLong: "Tekst je predug za snimku (više od milijun znakova). Ništa nije poslano ni skraćeno.",
  unsendable: "Tekst sadrži znak koji se ne može poslati. Ništa nije poslano ni skraćeno.",
  refused: "Ductura nije primila zadnju snimku. Ništa nije skraćeno; nova snimka šalje se nakon sljedeće promjene teksta.",
  unsaved: "Ovaj dokument još nije pohranjen kao datoteka: veza traje dok je ova ploča otvorena.",
  pairTitle: "Poveži ovaj dokument s radom",
  pairLead: "U Ducturi otvorite zadatak, odaberite „Poveži dokument iz Worda” i ovdje upišite kod koji vam Ductura pokaže.",
  codeLabel: "Kod iz Ducture",
  codeHint: "Kod ima 8 znakova, vrijedi 10 minuta i samo jednom.",
  pair: "Poveži dokument",
  pairing: "Povezivanje…",
  codeInvalid: "Kod ima 8 znakova, slova i brojke. Provjerite ga i upišite ponovno.",
  codeWrong: "Ductura ne prepoznaje taj kod: možda je istekao ili je već upotrijebljen. Zatražite novi kod u Ducturi.",
  codeUnavailable: "Ductura trenutačno ne odgovara. Pokušajte ponovno za nekoliko minuta.",
  whatTitle: "Što dodatak šalje",
  whatSent: "Snimke cijelog teksta ovog dokumenta, označene kao tekst pisan izvan Ducture.",
  whatNever: "Nikad pritisnute tipke, sadržaj međuspremnika, druge dokumente, druge programe ni zaslon.",
  whatSee: "Sve poslano vidite uz zadatak u Ducturi, gdje vezu možete i prekinuti.",
  endedHere: "Veza je prekinuta. Ništa se više ne šalje.",
  endedRevoked: "Veza je prekinuta u Ducturi. Ništa se više ne šalje.",
  disconnect: "Prekini vezu",
  disconnectTitle: "Prekinuti vezu s Ducturom?",
  disconnectBody: "Dodatak odmah zaboravlja vezu i više ništa ne šalje. Poslano ostaje uz zadatak u Ducturi. Da veza prestane vrijediti i u Ducturi, prekinite je i ondje.",
  cancel: "Odustani",
  sentTitle: "Poslano s ovog računala",
  sentEmpty: "Još ništa nije poslano.",
  sentSnapshot: "Snimka teksta",
  sentCharacters: "{n} znakova",
  sentCharactersOne: "{n} znak",
  sentCharactersFew: "{n} znaka",
  sentNote: "Ovdje je najviše 50 najnovijih snimki. Sve zapise vidite uz zadatak u Ducturi.",
} as const;

export type DodatakWordText = { readonly [K in keyof typeof dodatakWordHr]: string };
