import type { ReactNode } from "react";
import { RailIcon, type RailIconName } from "./rail-icons";

// The rail's places in two flat tones (DIZ-IKONE-TRAKA, Daniel 3. 12.): filled shapes on a 24 px grid, a light
// back and a deep front, after the sample ikone-prijedlog-3011. Only the rail uses them; the editor keeps
// its own set (icons/) and the small controls (chevron, close, theme) keep the stroke icons.

type Tone = "indigo" | "teal" | "coral" | "amber";

// Each tone: the light back and the deep front, both flat (set B, Daniel 3. 12.).
const TONES: Record<Tone, readonly [string, string]> = {
  indigo: ["#7d6ee8", "#4a3fb5"],
  teal: ["#3fb39a", "#1d7466"],
  coral: ["#ec7070", "#b23a4c"],
  amber: ["#e0a043", "#9a5b22"],
};

type Art = { tone: Tone; draw: (back: string, front: string) => ReactNode };

const ART: Partial<Record<RailIconName, Art>> = {
  settings: {tone:"teal",draw:(b,f)=><><rect x="3" y="3" width="18" height="18" rx="4" fill={b}/><path d="M7 9h10M7 15h10" stroke="white" strokeWidth="1.7" strokeLinecap="round"/><circle cx="10" cy="9" r="2.4" fill={f}/><circle cx="14" cy="15" r="2.4" fill={f}/></>},
  tasks: { tone: "indigo", draw: (b, f) => <>
    <rect x="3" y="3" width="18" height="18" rx="4" fill={b} />
    <path d="m6.5 8.5 1.6 1.6 3-3M6.5 15.5l1.6 1.6 3-3" fill="none" stroke={f} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.5 9h4M13.5 16h4" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
  </> },
  courses: { tone: "teal", draw: (b, f) => <>
    <path d="M2 5.5C2 4.7 2.7 4 3.5 4H8a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H3.5C2.7 18 2 17.3 2 16.5z" fill={f} />
    <path d="M22 5.5c0-.8-.7-1.5-1.5-1.5H16a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h5.5c.8 0 1.5-.7 1.5-1.5z" fill={b} />
    <path d="M15 9h4M15 12.5h4M5 9h4M5 12.5h4" stroke="#fff" strokeOpacity=".85" strokeWidth="1.5" strokeLinecap="round" />
  </> },
  works: { tone: "indigo", draw: (b, f) => <>
    <path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill={b} />
    <path d="M14 2v4.5c0 .8.7 1.5 1.5 1.5H20z" fill={f} />
    <path d="M8 12.5h8M8 16.5h5" stroke={f} strokeWidth="2" strokeLinecap="round" />
  </> },
  workspace: { tone: "amber", draw: (b, f) => <>
    <path d="M8.5 7V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2" fill="none" stroke={f} strokeWidth="2" />
    <rect x="2" y="6.5" width="20" height="14" rx="3" fill={b} />
    <path d="M2 12.5h20" stroke={f} strokeWidth="1.5" />
    <rect x="10" y="10.5" width="4" height="4" rx="1" fill={f} />
  </> },
  enroll: { tone: "indigo", draw: (b, f) => <>
    <rect x="9" y="2.5" width="6" height="19" rx="2" fill={b} />
    <rect x="2.5" y="9" width="19" height="6" rx="2" fill={f} />
  </> },
  fast: { tone: "amber", draw: (b, f) => <>
    <path d="M13.5 2 4 13.5h7L9.5 22 20 9.5h-7z" fill={b} />
    <path d="M13.5 2 11 13.5H4zM9.5 22 13 9.5h7z" fill={f} fillOpacity=".55" />
  </> },
  people: { tone: "teal", draw: (b, f) => <>
    <circle cx="16.5" cy="7.5" r="3" fill={b} />
    <path d="M12.5 20v-1.5a4.5 4.5 0 0 1 4-4.5 4.5 4.5 0 0 1 5 4.5V20z" fill={b} />
    <circle cx="9" cy="7" r="4" fill={f} />
    <path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2z" fill={f} />
  </> },
  summary: { tone: "teal", draw: (b, f) => <>
    <rect x="3" y="3" width="18" height="18" rx="4" fill={b} />
    <path d="M8 16.5v-3M12 16.5v-9M16 16.5v-6" stroke={f} strokeWidth="2.5" strokeLinecap="round" />
  </> },
  institution: { tone: "indigo", draw: (b, f) => <>
    <path d="M12 2.5 2.5 8h19z" fill={f} />
    <rect x="4" y="9.5" width="16" height="9" fill={b} />
    <path d="M7.5 10v8M12 10v8M16.5 10v8" stroke={f} strokeWidth="2" />
    <rect x="2.5" y="19" width="19" height="2.5" rx="1" fill={f} />
  </> },
  rules: { tone: "amber", draw: (b, f) => <>
    <path d="M2 15.5 5 8l3 7.5a3.5 3.5 0 0 1-6 0zM16 15.5 19 8l3 7.5a3.5 3.5 0 0 1-6 0z" fill={b} />
    <path d="M12 3v17M4 7h16M8 21h8" stroke={f} strokeWidth="2" strokeLinecap="round" />
    <circle cx="12" cy="4" r="2" fill={f} />
  </> },
  archive: { tone: "teal", draw: (b, f) => <>
    <path d="M4 9h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill={b} />
    <rect x="2" y="3" width="20" height="6" rx="1.5" fill={f} />
    <path d="M10 13h4" stroke={f} strokeWidth="2" strokeLinecap="round" />
  </> },
  database: { tone: "indigo", draw: (b, f) => <>
    <path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5z" fill={b} />
    <path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3" fill="none" stroke={f} strokeWidth="1.5" />
    <ellipse cx="12" cy="5" rx="9" ry="3" fill={f} />
  </> },
  // The places of "Ostalo" (Daniel 3. 12.): each drawn after what it offers, not a shared shape.
  questionnaire: { tone: "teal", draw: (b, f) => <>
    <rect x="4" y="4" width="16" height="18" rx="3" fill={b} />
    <rect x="8" y="2" width="8" height="4.5" rx="1.5" fill={f} />
    <circle cx="8.5" cy="11.5" r="1.4" fill={f} />
    <circle cx="8.5" cy="16.5" r="1.4" fill={f} />
    <path d="M11.5 11.5h5M11.5 16.5h5" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
  </> },
  highlight: { tone: "amber", draw: (b, f) => <>
    <rect x="4" y="2" width="16" height="20" rx="3" fill={b} />
    <rect x="7" y="12.5" width="10" height="4" rx="1" fill={f} />
    <path d="M8 7h8M8 19h5" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
  </> },
  download: { tone: "indigo", draw: (b, f) => <>
    <path d="M3 13.5h4.5l1.5 2.5h6l1.5-2.5H21V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill={b} />
    <path d="M12 3v9.5M8 8.5l4 4 4-4" fill="none" stroke={f} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  journal: { tone: "teal", draw: (b, f) => <>
    <rect x="5" y="2" width="15" height="20" rx="3" fill={b} />
    <path d="M8 2h2v20H8a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3z" fill={f} />
    <path d="M3 7h4M3 12h4M3 17h4" stroke={f} strokeWidth="2" strokeLinecap="round" />
    <path d="M13 8h4M13 12h2.5" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
  </> },
  key: { tone: "amber", draw: (b, f) => <>
    <circle cx="15" cy="9" r="6.5" fill={b} />
    <circle cx="16.5" cy="7.5" r="1.8" fill={f} />
    <path d="M10.4 13.6 3 21M5.5 18.5 8 21M8 16l2 2" fill="none" stroke={f} strokeWidth="2.4" strokeLinecap="round" />
  </> },
  hourglass: { tone: "teal", draw: (b, f) => <>
    <path d="M7 4.5h10c0 4-5 5.5-5 7.5 0 2 5 3.5 5 7.5H7c0-4 5-5.5 5-7.5 0-2-5-3.5-5-7.5z" fill={b} />
    <path d="M9 7.5h6c-.8 1.3-3 2.2-3 3.3 0-1.1-2.2-2-3-3.3zM8.8 19.5c.6-1.8 3.2-2.8 3.2-3.8 0 1 2.6 2 3.2 3.8z" fill={f} />
    <rect x="5" y="2" width="14" height="2.5" rx="1.2" fill={f} />
    <rect x="5" y="19.5" width="14" height="2.5" rx="1.2" fill={f} />
  </> },
  personExport: { tone: "indigo", draw: (b, f) => <>
    <circle cx="9.5" cy="7.5" r="4" fill={f} />
    <path d="M2.5 21v-1.5A5.5 5.5 0 0 1 8 14h3a5.5 5.5 0 0 1 3.5 1.3V21z" fill={b} />
    <path d="M19 12.5v8M16 17.5l3 3 3-3" fill="none" stroke={f} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  mentor: { tone: "indigo", draw: (b, f) => <>
    <path d="M6 12.5V16c0 1.7 2.7 3 6 3s6-1.3 6-3v-3.5z" fill={b} />
    <path d="M21.4 10.9 12.8 14.8a2 2 0 0 1-1.6 0L2.6 10.9a1 1 0 0 1 0-1.8l8.6-3.9a2 2 0 0 1 1.6 0l8.6 3.9a1 1 0 0 1 0 1.8z" fill={f} />
    <path d="M21.5 10v6" stroke={f} strokeWidth="2" strokeLinecap="round" />
  </> },
  rights: { tone: "amber", draw: (b, f) => <>
    <path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z" fill={b} />
    <path d="m8.5 12.5 2.5 2.5 4.5-5" fill="none" stroke={f} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  link: { tone: "amber", draw: (b, f) => <>
    <rect x="2.5" y="8" width="11" height="8" rx="4" fill="none" stroke={b} strokeWidth="3" />
    <rect x="10.5" y="8" width="11" height="8" rx="4" fill="none" stroke={f} strokeWidth="3" />
  </> },
  place: { tone: "indigo", draw: (b, f) => <>
    <circle cx="12" cy="12" r="6" fill={b} />
    <circle cx="12" cy="12" r="2.5" fill={f} />
  </> },
  more: { tone: "amber", draw: (b, f) => <>
    <rect x="3" y="3" width="8" height="8" rx="2.5" fill={f} />
    <rect x="13" y="3" width="8" height="8" rx="2.5" fill={b} />
    <rect x="3" y="13" width="8" height="8" rx="2.5" fill={b} />
    <rect x="13" y="13" width="8" height="8" rx="2.5" fill={f} />
  </> },
  // "Natrag" in the place of "Ostalo" (Daniel 3. 12., O3): the same tone, a light square and a deep arrow.
  back: { tone: "amber", draw: (b, f) => <>
    <rect x="3" y="3" width="18" height="18" rx="4" fill={b} />
    <path d="M16.5 12h-8.5M11.5 8l-4 4 4 4" fill="none" stroke={f} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  person: { tone: "teal", draw: (b, f) => <>
    <circle cx="12" cy="12" r="11" fill={b} />
    <circle cx="12" cy="9.5" r="4" fill={f} />
    <path d="M4.6 19.8a8 8 0 0 1 14.8 0A11 11 0 0 1 12 23a11 11 0 0 1-7.4-3.2z" fill={f} />
  </> },
  collapse: { tone: "indigo", draw: (b, f) => <>
    <rect x="3" y="3" width="18" height="18" rx="4" fill={b} />
    <path d="M7 3h2v18H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill={f} />
    <path d="m16 15-3-3 3-3" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  expand: { tone: "indigo", draw: (b, f) => <>
    <rect x="3" y="3" width="18" height="18" rx="4" fill={b} />
    <path d="M7 3h2v18H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill={f} />
    <path d="m13.5 9 3 3-3 3" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  // The account menu (M3 C, Daniel 3. 12.), each row in its own tone like the places.
  profile: { tone: "teal", draw: (b, f) => <>
    <rect x="2.5" y="4" width="19" height="16" rx="4" fill={b} />
    <circle cx="9" cy="10.5" r="2.6" fill={f} />
    <path d="M4.8 17.2c.6-2.1 2.3-3.3 4.2-3.3s3.6 1.2 4.2 3.3z" fill={f} />
    <path d="M15 10h3.5M15 14h2.5" stroke={f} strokeWidth="2" strokeLinecap="round" />
  </> },
  theme: { tone: "amber", draw: (b, f) => <>
    <circle cx="12" cy="12" r="9.5" fill={b} />
    <path d="M12 2.5a9.5 9.5 0 0 0 0 19z" fill={f} />
    <path d="M12 8a4 4 0 0 1 0 8z" fill={f} />
    <path d="M12 8a4 4 0 0 0 0 8z" fill={b} />
  </> },
  palette: { tone: "indigo", draw: (b) => <>
    <path d="M12 2a10 10 0 0 0 0 20c4 0 1-4 3-6s7 1 7-5c0-5-5-9-10-9Z" fill={b} />
    <circle cx="7" cy="9" r="1.7" fill="#f1deff" /><circle cx="12" cy="6.8" r="1.7" fill="#f1deff" />
    <circle cx="17" cy="9" r="1.7" fill="#f1deff" /><circle cx="7" cy="14" r="1.7" fill="#f1deff" />
  </> },
  search: { tone: "indigo", draw: (b, f) => <>
    <circle cx="10.5" cy="10.5" r="7.5" fill={b} />
    <path d="m16 16 5 5" fill="none" stroke={f} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M7 10a3.5 3.5 0 0 1 3.5-3.5" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" strokeLinecap="round" />
  </> },
  help: { tone: "indigo", draw: (b, f) => <>
    <path d="M3 7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4h-5l-5 3.5V18a4 4 0 0 1-4-4z" fill={b} />
    <path d="M9.7 8.4a2.3 2.3 0 1 1 3.3 2.1c-.6.3-1 .8-1 1.5" fill="none" stroke={f} strokeWidth="2.1" strokeLinecap="round" />
    <circle cx="12" cy="14.6" r="1.2" fill={f} />
  </> },
  a11y: { tone: "teal", draw: (b, f) => <>
    <circle cx="12" cy="12" r="10" fill={b} />
    <circle cx="12" cy="6.8" r="1.8" fill={f} />
    <path d="M7.2 9.8h9.6M12 9.8v4l-2.6 4.6M12 13.8l2.6 4.6" fill="none" stroke={f} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  flag: { tone: "coral", draw: (b, f) => <>
    <path d="M6.5 3.5h12l-2.8 4.5 2.8 4.5h-12z" fill={b} />
    <rect x="4" y="2" width="2.6" height="20" rx="1.3" fill={f} />
  </> },
  signOut: { tone: "coral", draw: (b, f) => <>
    <rect x="2.5" y="3" width="12" height="18" rx="3.5" fill={b} />
    <path d="M9.5 12h11.5M17.5 8.5 21 12l-3.5 3.5" fill="none" stroke={f} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  // The kinds of a notification (Daniel 3. 12., layout A): the panel draws them like the rail.
  layers: { tone: "indigo", draw: (b, f) => <>
    <path d="M12 3 21.5 8 12 13 2.5 8z" fill={f} />
    <path d="M4.6 11.6 12 15.5l7.4-3.9 2.1 1.1L12 17.7 2.5 12.7zM4.6 15.9 12 19.8l7.4-3.9 2.1 1.1L12 22 2.5 17z" fill={b} />
  </> },
  calendar: { tone: "amber", draw: (b, f) => <>
    <rect x="3" y="4.5" width="18" height="16.5" rx="4" fill={b} />
    <path d="M3 8.5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4V10H3z" fill={f} />
    <rect x="7" y="2" width="2.4" height="5" rx="1.2" fill={f} />
    <rect x="14.6" y="2" width="2.4" height="5" rx="1.2" fill={f} />
    <circle cx="12" cy="15.5" r="2.4" fill={f} />
  </> },
  // "Moj tjedan": a calendar of days, the light back, the deep head and the day marks in white.
  week: { tone: "teal", draw: (b, f) => <>
    <rect x="3" y="4.5" width="18" height="16.5" rx="4" fill={b} />
    <path d="M3 8.5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4V10H3z" fill={f} />
    <rect x="7" y="2" width="2.4" height="5" rx="1.2" fill={f} />
    <rect x="14.6" y="2" width="2.4" height="5" rx="1.2" fill={f} />
    <path d="M7.5 13.5h.01M12 13.5h.01M16.5 13.5h.01M7.5 17.5h.01M12 17.5h.01" stroke="#fff" strokeOpacity=".9" strokeWidth="2.4" strokeLinecap="round" />
  </> },
  comment: { tone: "indigo", draw: (b, f) => <>
    <path d="M3 6.5A3.5 3.5 0 0 1 6.5 3h11A3.5 3.5 0 0 1 21 6.5v8a3.5 3.5 0 0 1-3.5 3.5H12l-5 4v-4h-.5A3.5 3.5 0 0 1 3 14.5z" fill={b} />
    <path d="M7.5 8.5h9M7.5 12.5h6" stroke={f} strokeWidth="2" strokeLinecap="round" />
  </> },
  submitted: { tone: "teal", draw: (b, f) => <>
    <path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill={b} />
    <path d="m8 14 2.8 2.8L16.5 11" fill="none" stroke={f} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  bell: { tone: "indigo", draw: (b, f) => <>
    <path d="M12 2.5a6.5 6.5 0 0 0-6.5 6.5c0 4.5-1.4 6-2.6 7.2-.6.6-.2 1.8.7 1.8h16.8c.9 0 1.3-1.2.7-1.8-1.2-1.2-2.6-2.7-2.6-7.2A6.5 6.5 0 0 0 12 2.5z" fill={b} />
    <path d="M9.5 19.5a2.5 2.5 0 0 0 5 0z" fill={TONES.amber[0]} />
    <path d="M8.5 8.5a3.5 3.5 0 0 1 3.5-3.5" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" strokeLinecap="round" />
    <circle cx="12" cy="2.5" r="1.5" fill={f} />
  </> },
  // A work pinned to the rail (Daniel 4. 12.): a push pin, the head light, the cap and the needle deep.
  pin: { tone: "coral", draw: (b, f) => <>
    <path d="M12 15.5V22" stroke={f} strokeWidth="2" strokeLinecap="round" />
    <path d="M8.6 5h6.8l.9 6.2c2 .9 3.2 2.2 3.2 3.8a.9.9 0 0 1-.9.9H5.4a.9.9 0 0 1-.9-.9c0-1.6 1.2-2.9 3.2-3.8z" fill={b} />
    <rect x="7" y="2" width="10" height="3.6" rx="1.8" fill={f} />
    <path d="M10.6 7.5v3.5" stroke="#fff" strokeOpacity=".7" strokeWidth="1.5" strokeLinecap="round" />
  </> },
};

/** The deep tone of a place (white text on it keeps >= 4.5:1); a name without a drawing takes indigo. */
export function railTone(name: RailIconName): string {
  return TONES[ART[name]?.tone ?? "indigo"][1];
}

/** A place of the rail in two tones; a name without a drawing falls back to the stroke icon. */
export function RailArt({ name, className, colors }: {
  name: RailIconName;
  className?: string | undefined;
  /** Other back and front colours, e.g. light ones on the tone of the flyout. */
  colors?: readonly [string, string] | undefined;
}) {
  const art = ART[name === "messages" ? "comment" : name];
  if (art === undefined) return <RailIcon name={name} className={className} />;
  const [back, front] = colors ?? TONES[art.tone];
  return (
    <svg className={className} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" data-art={name}>
      {art.draw(back, front)}
    </svg>
  );
}
