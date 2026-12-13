// P4 (alati): the icons are the app's own set, Phosphor (MIT) as already copied in host/public/landing/icons, like P1 (margina).
// Search and the cross are the Phosphor Light paths of ui SearchField (same set, copied as paths); plus and minus are the
// plain characters. Where the set has no matching glyph the nearest one stands (deviations, by name):
//   Download, Printer, FileDown, FileText, BookOpen -> document;  Menu, Ellipsis -> bullet list;
//   Moon, Sun, SunMoon -> circle-half;  Type -> text-t-slash;  Columns2 -> copy;  FileCheck2 -> check;
//   Eye -> pen-nib;  Feather, NotebookPen -> pencil;  MessagesSquare, Speech -> conversation (envelope);
//   ListTree -> path;  LayoutGrid -> chart-bar;  CirclePlay -> clock;  Minimize -> caret down; Maximize -> caret up.
// Always decorative: the button that holds one carries the name.
import type { CSSProperties, ReactElement } from "react";
import {
  CaretDownIcon,
  CheckIcon,
  ClearFormattingIcon,
  ClockIcon,
  CommentIcon,
  ConversationIcon,
  CopyIcon,
  DocumentIcon,
  BulletListIcon,
  PathIcon,
  PencilIcon,
  ProcessSummaryIcon,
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
    case "Download": case "Printer": case "FileDown": case "FileText": case "BookOpen": return <DocumentIcon {...p} />;
    case "Menu": case "Ellipsis": return <BulletListIcon {...p} />;
    case "Moon": case "Sun": case "SunMoon": return <SheetThemeIcon {...p} />;
    case "Type": return <ClearFormattingIcon {...p} />;
    case "Columns2": return <CopyIcon {...p} />;
    case "Eye": return <CommentIcon {...p} />;
    case "Feather": case "NotebookPen": return <PencilIcon {...p} />;
    case "MessagesSquare": case "Speech": return <ConversationIcon {...p} />;
    case "ListTree": return <PathIcon {...p} />;
    case "LayoutGrid": return <ProcessSummaryIcon {...p} />;
    case "CirclePlay": return <ClockIcon {...p} />;
    case "Minimize": return <CaretDownIcon {...p} />;
    case "Maximize": return <CaretDownIcon {...p} style={UP} />;
  }
}

const UP: CSSProperties = { transform: "rotate(180deg)" };
