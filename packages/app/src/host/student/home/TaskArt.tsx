import type { ReactNode } from "react";

import type { TaskRow } from "./model";

/**
 * The sign of a task row, drawn like the rail and the notifications (rail-art, DIZ-IKONE-TRAKA): two flat
 * tones on a 24 px grid, a light back and a deep front, the same four tones. Each kind its own shape.
 */
const TONES = {
  indigo: ["#7d6ee8", "#4a3fb5"],
  teal: ["#3fb39a", "#1d7466"],
  coral: ["#ec7070", "#b23a4c"],
  amber: ["#e0a043", "#9a5b22"],
} as const;

type Sign = TaskRow["kind"] | "late";

const ART: Record<Sign, { tone: keyof typeof TONES; draw: (b: string, f: string) => ReactNode }> = {
  // A work under way: the page with a pencil on it.
  rad: { tone: "amber", draw: (b, f) => <>
    <path d="M6 2h8l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill={b} />
    <path d="M7.5 9h6M7.5 13h4" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
    <path d="m19.6 11.4 2 2a1 1 0 0 1 0 1.4l-7.3 7.3-3.3.9.9-3.3 7.3-7.3a1 1 0 0 1 1.4 0z" fill={f} />
  </> },
  // A task not begun: the layers of an assignment, as the notification of a new one.
  zadatak: { tone: "indigo", draw: (b, f) => <>
    <path d="M12 3 21.5 8 12 13 2.5 8z" fill={f} />
    <path d="M4.6 11.6 12 15.5l7.4-3.9 2.1 1.1L12 17.7 2.5 12.7zM4.6 15.9 12 19.8l7.4-3.9 2.1 1.1L12 22 2.5 17z" fill={b} />
  </> },
  // Instructions to read first: a clipboard of lines.
  obavijest: { tone: "teal", draw: (b, f) => <>
    <rect x="4" y="4" width="16" height="18" rx="3" fill={b} />
    <rect x="8" y="2" width="8" height="4.5" rx="1.5" fill={f} />
    <path d="M8 11h8M8 15h8M8 19h5" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeLinecap="round" />
  </> },
  // A work handed in: the page with a tick, as the notification of a submission.
  predano: { tone: "teal", draw: (b, f) => <>
    <path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill={b} />
    <path d="m8 14 2.8 2.8L16.5 11" fill="none" stroke={f} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </> },
  // A passed deadline: the calendar of the deadline, in coral, with a mark.
  late: { tone: "coral", draw: (b, f) => <>
    <rect x="3" y="4.5" width="18" height="16.5" rx="4" fill={b} />
    <path d="M3 8.5a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4V10H3z" fill={f} />
    <rect x="7" y="2" width="2.4" height="5" rx="1.2" fill={f} />
    <rect x="14.6" y="2" width="2.4" height="5" rx="1.2" fill={f} />
    <path d="M12 12.6v3" stroke={f} strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="12" cy="18.4" r="1.3" fill={f} />
  </> },
};

/** The row's sign: what the task is, or that its deadline has passed. */
export function TaskArt({ kind, late, className }: { kind: TaskRow["kind"]; late: boolean; className?: string | undefined }) {
  const sign: Sign = late ? "late" : kind;
  const art = ART[sign];
  const [back, front] = TONES[art.tone];
  return (
    <svg className={className} viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" focusable="false" data-art={sign}>
      {art.draw(back, front)}
    </svg>
  );
}
