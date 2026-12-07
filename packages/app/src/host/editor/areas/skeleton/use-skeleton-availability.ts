// WEB-DIZ-B-V21: the "Kostur rada" item follows the document: a heading renamed or removed changes which sections
// are present, and the toolbar's own snapshot does not look at the text, so this listens to the editor itself.
import type { Editor } from "@tiptap/core";
import { useSettledDoc } from "../../../../../../../src/components/editor/use-editor-read.ts";
import type { RuleProfile } from "../../rules/profiles";
import { skeletonAvailability, type SkeletonAvailability } from "./skeleton";

/** Read again with the text, once typing pauses: the toolbar is drawn again with it (Daniel 7. 12.: letters lagged). */
export function useSkeletonAvailability(editor: Editor | null, profile: RuleProfile | null): SkeletonAvailability {
  useSettledDoc(editor);
  return skeletonAvailability(editor, profile);
}