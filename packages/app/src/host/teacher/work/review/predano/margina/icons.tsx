// P1 (margina): icons come from the set the teacher pages already use (Phosphor Duotone, host/public/landing/icons).
// That set has no plus, cross, bin or frame glyph; where a control carries a visible label the icon is left out,
// and the plus and the cross are the plain characters. Decorative: the control that holds one carries the name.
import type { ReactElement } from "react";
import {
  CheckIcon,
  CommentIcon,
  ConversationIcon,
  DocumentIcon,
  LockIcon,
  PencilIcon,
} from "../../../../../public/landing/icons";

export type GlyphName =
  | "plus"
  | "check"
  | "checks"
  | "x"
  | "pencil"
  | "trash"
  | "lock"
  | "feather"
  | "speech"
  | "notebook"
  | "voice"
  | "scan"
  | "talk";

export function Glyph({ name, size = 17 }: { readonly name: GlyphName; readonly size?: number }): ReactElement | null {
  const p = { width: size, height: size } as const;
  switch (name) {
    case "check":
    case "checks":
      return <CheckIcon {...p} />;
    case "pencil":
    case "feather":
      return <PencilIcon {...p} />;
    case "lock":
      return <LockIcon {...p} />;
    case "voice":
      return <CommentIcon {...p} />;
    case "speech":
    case "talk":
      return <ConversationIcon {...p} />;
    case "notebook":
      return <DocumentIcon {...p} />;
    case "plus":
      return <span aria-hidden="true">+</span>;
    case "x":
      return <span aria-hidden="true">×</span>;
    case "trash":
    case "scan":
      return null;
  }
}
