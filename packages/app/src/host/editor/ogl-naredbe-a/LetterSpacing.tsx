// ED-POB-116: the space between the letters of the selected text, as Word's "Spacing" under Font (document v5 §3).
import type { Editor } from "@tiptap/core";
import { sampleAHr } from "../../../../../../src/components/editor/commands/sample-a.messages.hr";
import { OglField } from "../../../../../../src/components/editor/ogl-modal/OglModal";

const t = sampleAHr.style.spacing;
/** Twentieths of a point; 0 is no mark. */
const CHOICES = [[-20, t.condensed], [0, t.normal], [20, t.expanded1], [40, t.expanded2]] as const;

/** The spacing all the selected text shares; null when it is mixed. */
function spacingOf(editor: Editor): number | null {
  const { doc, selection, storedMarks } = editor.state;
  const type = editor.schema.marks.letterSpacing!;
  const found = new Set<number>();
  if (selection.empty) found.add((type.isInSet(storedMarks ?? selection.$from.marks())?.attrs.twips as number) ?? 0);
  else doc.nodesBetween(selection.from, selection.to, (node) => {
    if (node.isText) found.add((type.isInSet(node.marks)?.attrs.twips as number) ?? 0);
  });
  return found.size > 1 ? null : [...found][0] ?? 0;
}

export function setLetterSpacing(editor: Editor, twips: number): void {
  const chain = editor.chain().focus();
  if (twips === 0) chain.unsetMark("letterSpacing").run();
  else chain.setMark("letterSpacing", { twips }).run();
}

export function LetterSpacingField({ editor, onPick }: { editor: Editor; onPick: (twips: number) => void }) {
  const now = spacingOf(editor);
  return (
    <OglField name={t.title}>
      <select value={now === null ? "" : String(now)} onChange={(e) => onPick(Number(e.currentTarget.value))}>
        {now === null && <option value="" disabled>{t.mixed}</option>}
        {now !== null && !CHOICES.some(([value]) => value === now) && <option value={now} disabled>{t.other}</option>}
        {CHOICES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select>
    </OglField>
  );
}
