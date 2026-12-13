// P0 (okvir): the places the other parts of the submitted-work view plug into. A slot that is absent is simply not
// shown: the shell never draws a control that does nothing. Parts P1 to P4 export one component each from their
// own folder; the merge of those into one `OkvirSlots` value is done in the second round.
import type { ReactNode } from "react";

import type { Chapter } from "./model";

/** What every slot may need to know about the work it sits in. */
export type SlotContext = {
  readonly documentId: string;
  /** The submitted version shown, or null when the work has no numbered version. */
  readonly version: number | null;
  readonly chapters: readonly Chapter[];
  /** The paragraph the shell is currently showing at the top, for the margin and the bookmark. */
  readonly currentParagraph: string | null;
  /** How many chapters the teacher has marked as read (optional so test contexts stay small). */
  readonly readChapters?: number;
};

/** Per paragraph, rendered in the margin of the paper (P1: comments and notes pinned to a paragraph). */
export type MarginSlot = (paragraph: { readonly id: string; readonly text: string }, context: SlotContext) => ReactNode;

/** The two side panels next to Sadržaj (P1: Komentari, Bilješke). */
export type SidePanelsSlot = { readonly comments: (context: SlotContext) => ReactNode; readonly notes: (context: SlotContext) => ReactNode };

/** The final review (P2): the button in the top bar opens it; `preview` is "Prikaz studenta". */
export type ReviewSlot = { readonly open: (context: SlotContext, close: () => void) => ReactNode; readonly preview?: (context: SlotContext, close: () => void) => ReactNode };

/** A whole view in place of the shell's text (P3: Usporedba, O predaji). */
export type ViewSlot = (context: SlotContext) => ReactNode;

/** The reading-tools bar (P4: search, appearance, focus); rendered inside the bar under the top bar. */
export type ToolsSlot = (context: SlotContext) => ReactNode;

/** Wraps the reading column (P1: the provider of the margin, its dialogs and the menu over a selected text). */
export type WrapSlot = (children: ReactNode, context: SlotContext) => ReactNode;

/** The text of one paragraph with its marks (P1: MarginParagraph); `at` says where the paragraph stands in the work. */
export type ParagraphSlot = (paragraph: { readonly id: string; readonly text: string }, at: { readonly chapter: string; readonly position: number; readonly section: number }, context: SlotContext) => ReactNode;

/** The pencil at the end of a chapter title (a note on the chapter); absent: nothing is drawn. */
export type ChapterNoteSlot = (chapter: Chapter, context: SlotContext) => ReactNode;

export type OkvirSlots = {
  readonly chapterNote?: ChapterNoteSlot;
  /** How many open threads the Comments tab shows next to its name. */
  readonly commentCount?: number;
  readonly wrap?: WrapSlot;
  readonly paragraph?: ParagraphSlot;
  readonly margin?: MarginSlot;
  readonly sidePanels?: SidePanelsSlot;
  readonly review?: ReviewSlot;
  readonly compare?: ViewSlot;
  readonly receipt?: ViewSlot;
  readonly tools?: ToolsSlot;
  /** Links of "Ostali alati" that have a route; a missing one is hidden. */
  readonly links?: { readonly replay?: string };
};
