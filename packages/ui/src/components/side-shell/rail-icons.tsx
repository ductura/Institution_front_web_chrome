import type { ReactNode } from "react";

// The rail's icons: 24 px grid, stroke only. The shapes are Lucide's (ISC licence), as in the approved
// prototype (koncepti/staklo-2/traka.html). They are kept apart from the editor's toolbar set (icons/),
// which is a 16 px grid; the icon library of the app changes in a PR of its own.

const SHAPES = {
  messages: <path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5Z"/>,
  tasks: <><path d="M13 5h8" /><path d="M13 12h8" /><path d="M13 19h8" /><path d="m3 17 2 2 4-4" /><path d="m3 7 2 2 4-4" /></>,
  courses: <><path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /></>,
  works: <><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" /><path d="M14 2v5a1 1 0 0 0 1 1h5" /><path d="M10 9H8" /><path d="M16 13H8" /><path d="M16 17H8" /></>,
  workspace: <><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /><rect width="20" height="14" x="2" y="6" rx="2" /></>,
  enroll: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
  fast: <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" />,
  people: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  summary: <><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M18 17V9" /><path d="M13 17V5" /><path d="M8 17v-3" /></>,
  institution: <><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /><path d="M10 6h4" /><path d="M10 10h4" /><path d="M10 14h4" /><path d="M10 18h4" /></>,
  rules: <><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" /></>,
  archive: <><rect width="20" height="5" x="2" y="3" rx="1" /><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" /><path d="M10 12h4" /></>,
  database: <><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5V19A9 3 0 0 0 21 19V5" /><path d="M3 12A9 3 0 0 0 21 12" /></>,
  place: <circle cx="12" cy="12" r="3" />,
  collapse: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m16 15-3-3 3-3" /></>,
  expand: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m14 9 3 3-3 3" /></>,
  // The group "Ostalo" in the narrow rail and the person of the avatar.
  more: <><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></>,
  person: <><circle cx="12" cy="8" r="5" /><path d="M20 21a8 8 0 0 0-16 0" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></>,
  moon: <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />,
  // The notifications (VIZ-OBAVIJESTI): the bell, the kinds of a line, the marks.
  bell: <><path d="M10.268 21a2 2 0 0 0 3.464 0" /><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" /></>,
  dots: <><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>,
  popOut: <><path d="M15 3h6v6" /><path d="m21 3-7 7" /><path d="m3 21 7-7" /><path d="M9 21H3v-6" /></>,
  bellOff: <><path d="M10.268 21a2 2 0 0 0 3.464 0" /><path d="M17 17H4a1 1 0 0 1-.74-1.673C4.59 13.956 6 12.499 6 8a6 6 0 0 1 .258-1.742" /><path d="m2 2 20 20" /><path d="M8.668 3.01A6 6 0 0 1 18 8c0 2.687.77 4.653 1.707 6.05" /></>,
  close: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  checks: <><path d="M18 6 7 17l-5-5" /><path d="m22 10-7.5 7.5L13 16" /></>,
  calendar: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /></>,
  // "Moj tjedan": a week of days, a calendar with its day marks (Lucide calendar-days).
  week: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /><path d="M8 14h.01" /><path d="M12 14h.01" /><path d="M16 14h.01" /><path d="M8 18h.01" /><path d="M12 18h.01" /><path d="M16 18h.01" /></>,
  comment: <path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" />,
  layers: <><path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" /><path d="m2 12 8.58 3.91a2 2 0 0 0 1.66 0L21 12" /><path d="m2 17 8.58 3.91a2 2 0 0 0 1.66 0L21 17" /></>,
  submitted: <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>,
  back: <><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>,
  questionnaire: <><rect width="8" height="4" x="8" y="2" rx="1" ry="1" /><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><path d="M12 11h4" /><path d="M12 16h4" /><path d="M8 11h.01" /><path d="M8 16h.01" /></>,
  // The account menu (M3 C, Daniel 3. 12.): the profile card, help, accessibility, a report and the way out.
  profile: <><rect width="20" height="16" x="2" y="4" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M15 9h3" /><path d="M15 13h2" /><path d="M6 17a3 3 0 0 1 6 0" /></>,
  help: <><path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" /><path d="M9.5 8.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5" /><path d="M12 15h.01" /></>,
  a11y: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="7" r="1" /><path d="M7.5 10h9" /><path d="M12 10v4l-2.5 4.5" /><path d="m12 14 2.5 4.5" /></>,
  flag: <><path d="M4 22V4a1 1 0 0 1 1-1h13l-3 5 3 5H5" /></>,
  signOut: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>,
  palette: <><path d="M12 2a10 10 0 0 0 0 20c4 0 1-4 3-6s7 1 7-5c0-5-5-9-10-9Z" /><path d="M7 9h.01M12 7h.01M17 9h.01M7 14h.01" /></>,
  theme: <><circle cx="12" cy="12" r="10" /><path d="M12 2a10 10 0 0 0 0 20z" fill="currentColor" /></>,
  // The places of "Ostalo", each after what it offers (Daniel 3. 12.).
  highlight: <><path d="m9 11-6 6v3h9l3-3" /><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" /></>,
  download: <><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /></>,
  journal: <><path d="M2 6h4" /><path d="M2 10h4" /><path d="M2 14h4" /><path d="M2 18h4" /><rect width="16" height="20" x="4" y="2" rx="2" /><path d="M16 2v20" /></>,
  key: <><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" /><circle cx="16.5" cy="7.5" r=".5" fill="currentColor" /></>,
  hourglass: <><path d="M5 22h14" /><path d="M5 2h14" /><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22" /><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2" /></>,
  personExport: <><circle cx="10" cy="8" r="5" /><path d="M2 21a8 8 0 0 1 10.4-7.6" /><path d="M19 15v6" /><path d="m16 18 3 3 3-3" /></>,
  mentor: <><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></>,
  rights: <><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></>,
  // A work or a course pinned to the rail (Daniel 4. 12.).
  pin: <><path d="M12 17v5" /><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  // The way from the notifications panel to their settings in the profile (Daniel 3. 12.).
  settings: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>,
  // The student's search of tasks, courses and notifications (STU-PRETRAGA, Ctrl+K).
  search: <><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></>,
  // The files of a stage on "Moji radovi" (DIZ-POPIS-RADOVI) and the turn back to revision.
  files: <><path d="M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8" /><path d="M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z" /><path d="M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1" /></>,
  revise: <><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></>,
} satisfies Record<string, ReactNode>;

export type RailIconName = keyof typeof SHAPES;

// The place an item leads to, by the end of its path (the app may be served under a prefix).
const BY_PATH: readonly (readonly [string, RailIconName])[] = [
  ["/poruke","messages"],
  ["/student/moji-kolegiji", "courses"],
  ["/student/moji-radovi", "works"],
  ["/student/upitnici", "questionnaire"],
  ["/student/gradivo-za-kodiranje", "highlight"],
  ["/student/izvoz-kodiranja", "download"],
  ["/student/dnevnik-prakse", "journal"],
  ["/student/rokovi-u-kalendar", "calendar"],
  ["/student/zahtjev-za-mentorstvo", "mentor"],
  ["/student/moj-tjedan", "week"],
  ["/student/moji-zadaci", "tasks"],
  ["/student/nastavi-pisati", "workspace"],
  ["/student/upis-u-kolegij", "key"],
  ["/nastavnik/brz-put", "fast"],
  ["/nastavnik/radovi-uz-mentora", "people"],
  ["/nastavnik/zbirni-pregled", "summary"],
  ["/nastavnik/kalendar", "calendar"],
  ["/nastavnik/moji-kolegiji", "courses"],
  ["/ustanova/korisnici", "people"],
  ["/ustanova/kolegiji", "courses"],
  ["/ustanova/pravila-fakulteta", "rules"],
  ["/ustanova/cuvanje-podataka", "hourglass"],
  ["/ustanova/izvoz-podataka", "personExport"],
  ["/ustanova/isvu", "link"],
  ["/ustanova/postavke-fakulteta", "settings"],
  ["/ustanova/predlozak-etapa", "tasks"],
  ["/ustanova/pragovi-podrijetla", "submitted"],
  ["/ustanova/predlozak-rada", "works"],
  ["/ustanova/zavrsni-radovi", "mentor"],
  ["/ustanova/dnevnik-radnji", "journal"],
  ["/ustanova/prijave-problema", "flag"],
  ["/ustanova/pregled", "institution"],
  // The operator's bar (Figma 7. 12.).
  ["/operater/mjerila-pilota", "summary"],
  ["/operater/dogadaji", "layers"],
  ["/operater/sigurnosni-kljuc", "key"],
  ["/operater/stanje-sustava", "database"],
  ["/operater/aktivne-sesije", "people"],
  ["/operater/postavke", "settings"],
  ["/profil", "profile"],
  ["/kako-radi", "help"],
  ["/pristupacnost", "a11y"],
  ["/moja-prava", "rights"],
];

/** The icon of a navigation item by its path; a plain dot for a place that has none yet. */
export function railIconFor(href: string): RailIconName {
  // Daniel 5. 12.: "Ponovi vodič" leads to Moji zadaci with a query, and wears the help icon.
  if (/[?&]vodic=1\b/.test(href)) return "help";
  const path = href.split(/[?#]/)[0] ?? href;
  // Daniel 3. 12.: a pinned work (/student/radni-prostor/<id>, /nastavnik/rad/<id>) wears the icon of "Moji radovi".
  if (/\/(?:radni-prostor|rad)\/[^/]+$/.test(path)) return "works";
  return BY_PATH.find(([end]) => path.endsWith(end))?.[1] ?? "place";
}

export function RailIcon({ name, className }: { name: RailIconName; className?: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {SHAPES[name]}
    </svg>
  );
}

/** The Ductura mark (koncepti/naslovnica, symbol #znak): a D of the cream outline, copper and blue. */
export function DucturaMark({ className }: { className?: string | undefined }) {
  return (
    <svg className={className} viewBox="0 0 120 120" width="28" height="28" aria-hidden="true" focusable="false">
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M38 22 V98" stroke="#faf9f5" strokeWidth="40" />
        <path d="M38 22 C104 22 104 98 38 98" stroke="#faf9f5" strokeWidth="40" />
        <path d="M38 22 C104 22 104 98 38 98" stroke="#55acff" strokeWidth="24" />
        <path d="M38 22 V98" stroke="#8fb0e0" strokeWidth="24" />
        <path d="M38 22 V48" stroke="#8fb0e0" strokeWidth="24" />
        <path d="M38 98 C60 98 76 94 86 84" stroke="#55acff" strokeWidth="24" opacity=".85" />
      </g>
    </svg>
  );
}
