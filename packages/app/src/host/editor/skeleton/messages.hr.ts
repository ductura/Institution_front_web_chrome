// WEB-KOSTUR-RADA: words of the "Kostur novog rada" dialog and of the placeholders it puts into the work (Croatian interface text).
// The Lekta package is not available yet (Q-11), so the parts come from the invented rule profiles.
export const newWorkSkeletonMessages = {
  menu: "Kostur novog rada…",
  title: "Kostur novog rada",
  intro: "Novi rad možete započeti kosturom prema profilu fakulteta: izjava, sažetak i summary, ključne riječi, poglavlja i literatura. Umeću se naslovi i upute u uglatim zagradama; tekst pišete sami.",
  profileLine: (label: string) => `Profil: ${label}`,
  partsHeading: "Dijelovi koji će se umetnuti",
  criteriaHeading: "Kriteriji ovog zadatka (kostur ih ne upisuje u rad)",
  criteriaUnavailable: "Kriteriji zadatka trenutačno nisu dostupni.",
  undo: "Umetanje možete poništiti gumbom Poništi.",
  confirm: "Umetni kostur",
  cancel: "Odustani",
  notEmpty: "Kostur se umeće samo u prazan rad.",
  readOnly: "Rad se ne može uređivati.",
  applyError: "Kostur nije umetnut jer se rad u međuvremenu promijenio. Pokušajte ponovno.",
  done: "Kostur je umetnut. Zamijenite upute u uglatim zagradama svojim tekstom.",
  parts: { abstractHr: "Sažetak", abstractEn: "Summary", keywordsHr: "Ključne riječi", keywordsEn: "Keywords", literature: "Literatura" },
  hints: {
    title: "[Naslov rada]",
    abstractHr: "[Sažetak rada na hrvatskom jeziku.]",
    abstractEn: "[Summary of the work in English.]",
    keywordsHr: "[ključna riječ, ključna riječ, ključna riječ]",
    keywordsEn: "[keyword, keyword, keyword]",
    chapter: (title: string) => `[Tekst poglavlja: ${title}.]`,
    literature: "[Popis literature prema odabranom stilu navođenja.]",
    declaration: "[Tekst izjave prema predlošku fakulteta.]",
  },
} as const;
