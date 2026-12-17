import type { ReactNode } from "react";

const hole = <><rect x="3" y="3" width="12" height="12" rx="2" strokeDasharray="2 2.2" /><text x="9" y="12.8" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" stroke="none">?</text></>;

// Keep the student package's 24-unit Lucide drawings at their original stroke width.
// See public/ogledni-rad/vendor/lucide-LICENSE.txt.
const studentGlyphs: Record<string, ReactNode> = {
  undo: <><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" /></>,
  redo: <><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" /></>,
  bold: <><path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" /></>,
  italic: <><line x1="19" x2="10" y1="4" y2="4" /><line x1="14" x2="5" y1="20" y2="20" /><line x1="15" x2="9" y1="4" y2="20" /></>,
  underline: <><path d="M6 4v6a6 6 0 0 0 12 0V4" /><line x1="4" x2="20" y1="20" y2="20" /></>,
  bulletList: <><path d="M3 5h.01" /><path d="M3 12h.01" /><path d="M3 19h.01" /><path d="M8 5h13" /><path d="M8 12h13" /><path d="M8 19h13" /></>,
  quote: <><path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" /><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" /></>,
  more: <><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>,
};

const glyphs: Record<string, ReactNode> = {
  marker: <path d="m3.3 13 1-3.1 6.6-6.7 4 4-6.7 6.6H3.3ZM2.5 15.3h13" />,
  numberedList: <path d="M3 3.5l1-.5v4M3 9.5c2-1.6 3.3.8 1.4 2.4L3 13h2.3M8 5h7M8 9h7M8 13h7" />,
  cntHole: hole,
  cntCmt: <path d="M3 4h12v8.5H8.5L5.5 15v-2.5H3z" />,
  cntSrc: <path d="M6 3C3.8 5.5 3.8 12.5 6 15M12 3c2.2 2.5 2.2 9.5 0 12M7 11.5l4-5" />,
};

export function toolbarGlyph(id: string) {
  const student = studentGlyphs[id];
  const shape = student ?? glyphs[id];
  if (!shape) return undefined;
  return <svg width="18" height="18" viewBox={student ? "0 0 24 24" : "0 0 18 18"} fill="none" stroke="currentColor" strokeWidth={student ? 1.75 : 1.3}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>;
}
