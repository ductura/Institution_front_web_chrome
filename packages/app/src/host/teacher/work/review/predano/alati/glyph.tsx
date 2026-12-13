// P4 (alati): the icons are the app's own set, Phosphor (MIT) as already copied in host/public/landing/icons, like P1 (margina).
// Search and the cross are the Phosphor Light paths of ui SearchField (same set, copied as paths); plus and minus are the
// plain characters. Where the set has no matching glyph the nearest one stands (deviations, by name):
//   FileText, BookOpen -> document;
//   Moon, Sun, SunMoon -> circle-half;  FileCheck2 -> check;
//   Feather, NotebookPen -> pencil;  MessagesSquare, Speech -> conversation (envelope);
//   ListTree -> path.
// Drawn locally in the same style (line 1.125 on a 24 box, round caps; Lucide ISC paths as the start) where the set has
// no glyph of the same meaning: Download, Printer, FileDown, Eye, CirclePlay, Minimize, Maximize, LayoutGrid, Type,
// Columns2, Menu, Ellipsis.
// Always decorative: the button that holds one carries the name.
import type { ReactElement } from "react";
import {
  CheckIcon,
  ConversationIcon,
  DocumentIcon,
  PathIcon,
  PencilIcon,
  SheetThemeIcon,
} from "../../../../../public/landing/icons";

export type GlyphName =
  | "Search" | "Download" | "Menu" | "Ellipsis" | "X" | "Minus" | "Plus" | "Moon" | "Sun" | "FileText" | "BookOpen"
  | "Type" | "SunMoon" | "Minimize" | "Maximize" | "Printer" | "FileCheck2" | "Columns2" | "Eye" | "Feather"
  | "MessagesSquare" | "ListTree" | "NotebookPen" | "Check" | "LayoutGrid" | "CirclePlay" | "Speech" | "FileDown";

const MAGNIFIER = "M228.24,219.76l-51.38-51.38a86.15,86.15,0,1,0-8.48,8.48l51.38,51.38a6,6,0,0,0,8.48-8.48ZM38,112a74,74,0,1,1,74,74A74.09,74.09,0,0,1,38,112Z";
const CROSS = "M204.24,195.76a6,6,0,1,1-8.48,8.48L128,136.49,60.24,204.24a6,6,0,0,1-8.48-8.48L119.51,128,51.76,60.24a6,6,0,0,1,8.48-8.48L128,119.51l67.76-67.75a6,6,0,0,1,8.48,8.48L136.49,128Z";

function Line({ d, size }: { d: string; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}

export function Glyph({ name, size = 18 }: { name: GlyphName; size?: number }): ReactElement {
  const p = { width: size, height: size } as const;
  switch (name) {
    case "Search": return <Line d={MAGNIFIER} size={size} />;
    case "X": return <Line d={CROSS} size={size} />;
    case "Plus": return <span aria-hidden="true">+</span>;
    case "Minus": return <span aria-hidden="true">−</span>;
    case "Check": case "FileCheck2": return <CheckIcon {...p} />;
    case "FileText": case "BookOpen": return <DocumentIcon {...p} />;
    case "Moon": case "Sun": case "SunMoon": return <SheetThemeIcon {...p} />;
    case "Feather": case "NotebookPen": return <PencilIcon {...p} />;
    case "MessagesSquare": case "Speech": return <ConversationIcon {...p} />;
    case "ListTree": return <PathIcon {...p} />;
    default: return <Drawn name={name} size={size} />;
  }
}

const DRAWN = {
  Download: <><path d="M12 15V3" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5" /></>,
  Menu: <><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></>,
  Ellipsis: <><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>,
  Type: <><path d="M12 4v16" /><path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2" /><path d="M9 20h6" /></>,
  Minimize: <><path d="M8 3v3a2 2 0 0 1-2 2H3" /><path d="M21 8h-3a2 2 0 0 1-2-2V3" /><path d="M3 16h3a2 2 0 0 1 2 2v3" /><path d="M16 21v-3a2 2 0 0 1 2-2h3" /></>,
  Maximize: <><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></>,
  Printer: <><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" /><rect x="6" y="14" width="12" height="8" rx="1" /></>,
  Columns2: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M12 3v18" /></>,
  Eye: <><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></>,
  LayoutGrid: <><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></>,
  CirclePlay: <><path d="M9 9.003a1 1 0 0 1 1.517-.859l4.997 2.997a1 1 0 0 1 0 1.718l-4.997 2.997A1 1 0 0 1 9 14.996z" /><circle cx="12" cy="12" r="10" /></>,
  FileDown: <><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" /><path d="M14 2v5a1 1 0 0 0 1 1h5" /><path d="M12 18v-6" /><path d="m9 15 3 3 3-3" /></>,
} as const satisfies Partial<Record<GlyphName, ReactElement>>;

function Drawn({ name, size }: { name: GlyphName; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.125} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {DRAWN[name as keyof typeof DRAWN]}
    </svg>
  );
}
