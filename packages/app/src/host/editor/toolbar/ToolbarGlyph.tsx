import type { ReactNode } from "react";

const hole = <><rect x="3" y="3" width="12" height="12" rx="2" strokeDasharray="2 2.2" /><text x="9" y="12.8" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" stroke="none">?</text></>;

const glyphs: Record<string, ReactNode> = {
  undo: <path d="M6.5 4 3 7.5 6.5 11M3 7.5h7.5a3.75 3.75 0 0 1 0 7.5H8" />,
  redo: <path d="M11.5 4 15 7.5 11.5 11M15 7.5H7.5a3.75 3.75 0 0 0 0 7.5H10" />,
  bold: <text x="9" y="14" textAnchor="middle" fontSize="14" fontWeight="700" fill="currentColor" stroke="none" fontFamily="Georgia, serif">B</text>,
  italic: <text x="9" y="14" textAnchor="middle" fontSize="14" fontStyle="italic" fill="currentColor" stroke="none" fontFamily="Georgia, serif">I</text>,
  marker: <path d="m3.3 13 1-3.1 6.6-6.7 4 4-6.7 6.6H3.3ZM2.5 15.3h13" />,
  bulletList: <><circle cx="3.5" cy="5" r=".9" fill="currentColor" /><circle cx="3.5" cy="9" r=".9" fill="currentColor" /><circle cx="3.5" cy="13" r=".9" fill="currentColor" /><path d="M7 5h8M7 9h8M7 13h8" /></>,
  numberedList: <path d="M3 3.5l1-.5v4M3 9.5c2-1.6 3.3.8 1.4 2.4L3 13h2.3M8 5h7M8 9h7M8 13h7" />,
  quote: <path d="M4 6.5c0-1.5 1-2.5 2.5-2.5M4 6.5V9h2.5V6.5zM10 6.5C10 5 11 4 12.5 4M10 6.5V9h2.5V6.5zM4 12.5h10M4 15h6" />,
  // The prototype's "Više" (toolbar2.js IC.more): three dots.
  more: <><circle cx="4" cy="9" r="1.1" fill="currentColor" /><circle cx="9" cy="9" r="1.1" fill="currentColor" /><circle cx="14" cy="9" r="1.1" fill="currentColor" /></>,
  cntHole: hole,
  cntCmt: <path d="M3 4h12v8.5H8.5L5.5 15v-2.5H3z" />,
  cntSrc: <path d="M6 3C3.8 5.5 3.8 12.5 6 15M12 3c2.2 2.5 2.2 9.5 0 12M7 11.5l4-5" />,
};

export function toolbarGlyph(id: string) {
  const shape = glyphs[id];
  if (!shape) return undefined;
  return <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape}</svg>;
}
