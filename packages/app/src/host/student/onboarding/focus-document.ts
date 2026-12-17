/** The sheet the student writes in. */
export const EDITOR_SHEET = '.ProseMirror[contenteditable="true"]';

/**
 * ED-STUD-VODIC-FOKUS: after the guide closes (finish, skip, Esc) the keyboard goes back into the text of the work, not to
 * the help trigger. The caret stays where it was; with none in the sheet it goes to the start. False when there is no sheet.
 */
export function focusDocument(root: Document = document): boolean {
  const sheet = root.querySelector<HTMLElement>(EDITOR_SHEET);
  if (!sheet) return false;
  const selection = root.getSelection();
  const inside = selection !== null && selection.rangeCount > 0 && sheet.contains(selection.anchorNode);
  const kept = inside ? selection.getRangeAt(0).cloneRange() : null;
  sheet.focus({ preventScroll: true });
  if (kept && selection) {
    selection.removeAllRanges();
    selection.addRange(kept);
  } else if (selection) {
    const range = root.createRange();
    range.selectNodeContents(sheet);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
  }
  return root.activeElement === sheet || sheet.contains(root.activeElement);
}
