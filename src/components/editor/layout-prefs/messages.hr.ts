// ED-CIJELI: the words of the left panel's settings that the prototype names differently from the shared messages
// (rail.js `railcfg`: "Isti raspored", and "Traka napretka" among "U retku poglavlja"), plus the chapter row's bar and the sheet.
export const layoutPrefsHr = {
  same: "Isti raspored",
  rowParts: { words: "Broj riječi", bar: "Traka napretka", status: "Točka stanja", flags: "Napomene „za popraviti”" },
  /** The title of a chapter's progress bar (prototype `.rbar`): the words, and the goal when the server gave one. */
  barTitle: (words: number, goal: number | null) => `${words} ${goal === null ? "" : `od ${goal} `}riječi`,
} as const;
