// COP-4.1 (#3688): editor chapters -> CopilotInput. Pure, no mutation.
// CopilotInput fields (Faza 2 types.ts): title, keywords, targetWords,
// currentChapterId, workType, blocks, preSubmissionCheck.
import type { AssistChapter } from "../assist/blocks";
import type { CopilotBlock, CopilotInput } from "./types";
export interface FromEditorArgs {
  readonly title: string;
  readonly thesis?: string;
  readonly chapters: readonly AssistChapter[];
  readonly currentChapterId?: string;
  readonly workType?: string;
  readonly targetWords?: number;
}
export function copilotInputFromEditor(args: FromEditorArgs): CopilotInput {
  const blocks: CopilotBlock[] = [];
  for (const c of args.chapters) {
    if (c.parentId === null) blocks.push({ id: c.id, kind: "heading", text: c.title, level: 2, chapterId: c.id });
    else blocks.push({ id: c.id, kind: "heading", text: c.title, level: 3, chapterId: c.parentId });
    if (c.text.trim() !== "") blocks.push({ id: `${c.id}-text`, kind: "paragraph", text: c.text, chapterId: c.parentId ?? c.id });
  }
  const keywords = (args.thesis ?? "").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 6).slice(0, 8);
  return { title: args.title, keywords, currentChapterId: args.currentChapterId, workType: args.workType, targetWords: args.targetWords, blocks };
}
