// The mentor review's own mark and line icons (Ductura Studio 60, Nastavnik).
const paths = {
  studio: "M5 8a2 2 0 1 1-1 4 2 2 0 0 1 1-4Zm14 3a2 2 0 1 1-1 4 2 2 0 0 1 1-4ZM13 2a2 2 0 1 1-1 4 2 2 0 0 1 1-4ZM11 18a2 2 0 1 1-1 4 2 2 0 0 1 1-4ZM6 9l5-4m-4 6 10 1m0 2-5 5",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h6",
  compare: "M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5z M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5z",
  play: "M9.5 7.7v8.6l7-4.3z M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  eye: "M2 12S5.8 4.7 12 4.7 22 12 22 12s-3.8 7.3-10 7.3S2 12 2 12 M15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0",
  plan: "M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9z M8 14l2.5 2.5L16 11",
  up: "m6 15 6-6 6 6",
  layers: "m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5",
  down: "m6 9 6 6 6-6",
  right: "M9 6l6 6-6 6",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  panel: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z M9 4v16",
  menu: "M4 5h16M4 12h16M4 19h16",
  theme: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M12 2v20 M15 3v18 M18 5v14M20 7v10",
  focus: "M4 9V5a1 1 0 0 1 1-1h4 M15 4h4a1 1 0 0 1 1 1v4 M20 15v4a1 1 0 0 1-1 1h-4 M9 20H5a1 1 0 0 1-1-1v-4",
  shrink: "M9 4v5H4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5",
  chats: "M16 11a6.6 6.6 0 0 1-6.6 6.6 10 10 0 0 1-3.3-.7L2 18l1.2-3.9A7 7 0 1 1 16 11z M17.5 8a6.5 6.5 0 0 1 3.6 9l.9 4-4-1a7 7 0 0 1-6-.7",
  find: "M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0zM16 16l5 5",
  check: "m4 12 5 5L20 6",
  close: "m6 6 12 12M6 18 18 6",
} as const;

export function BrandMark() {
  return <svg width="36" height="33" aria-hidden="true" viewBox="0 0 52 46"><path fill="#f3d9a1" d="M1 4C13 6 24 11 32 19L38 15Q42 11 46 14L52 15L46 17Q44 21 38 24L28 30L8 45L17 29L4 33L22 22Z"/><path fill="#cdab69" d="M1 4L32 19L22 22Z M22 22L39 19L17 29L4 33Z"/><path fill="#ac8647" d="M17 29L27 27L8 45Z"/><path fill="#e1be7a" d="M21 13L15 0Q31 10 34 17L32 18Z"/></svg>;
}

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}
