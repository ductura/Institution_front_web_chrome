// P1 (margina): public entry. `Margina` is the one main component; the shell (P0) wraps its reading column with it
// and renders each paragraph with `MarginParagraph`. Props (see MarginaProps in Margina.tsx):
//   version        the submitted version shown; every anchor belongs to it
//   blocks         the paragraphs: { id, text, chapter, position, section? }
//   notes          the teacher's notes of this version: { id, block, version, start, end, quote, type, text }
//   comments       the student's conversation threads mapped to the margin: { ...anchor, id, resolved, body, replies?, href? }
//   activeSection  chapter open in the reader (its paragraphs come first in the paragraph picker)
//   focus          place to highlight in its paragraph
//   onSave(draft)  saves a note on the server, resolves { ok }; absent: read-only, no add or edit control is drawn
//   onDelete(id)   deletes a note on the server, resolves boolean; absent: no erase control
//   onLocate(a)    scrolls to and highlights a place ("U radu")
// A private note (type "personal") never reaches the student: see `studentVisible` in model.ts.
export { Margina, MarginParagraph, NoteRecord, CommentRecord, useMargina } from "./Margina";
export type { MarginaProps } from "./Margina";
export { studentVisible, validAnchor, quoted, NOTE_MAX } from "./model";
export type { Anchor, MarginBlock, MarginComment, MarginNote, NoteDraft, NoteType, SaveResult } from "./model";
export { marginaMessages } from "./messages.hr";
