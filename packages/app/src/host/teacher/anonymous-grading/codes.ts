// ANON-OCJENJIVANJE-LOGIKA: the code shown instead of a name while an assignment is graded anonymously
// (ANON-OCJENJIVANJE-SRV leaves the names out). It depends only on the assignment and the student, so every
// list of one assignment shows the same code, and the same student has another code in another assignment.
// It is a label, not a secret: hiding the name is the server's job.

/** Without 0/O, 1/I/L and U, so a code can be read aloud and copied by hand. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 6;

/** 32-bit FNV-1a with a final mix, so that ids which differ in one character give unrelated codes. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export function workCode(assignmentId: string, studentId: string): string {
  let rest = hash(`${assignmentId}/${studentId}`);
  let code = "";
  for (let i = 0; i < LENGTH; i++) {
    code += ALPHABET[rest % ALPHABET.length];
    rest = Math.floor(rest / ALPHABET.length);
  }
  return code;
}
