/**
 * One step in, for a list level (v4 §2.3) and for a paragraph (v5 §2.2): a quarter of an inch, as Word's. The sheet, the
 * Word file and the print page all take it from here; the server writes the same 360 twips (server/downloads/export).
 */
export const INDENT_STEP_TWIPS = 360;
const TWIPS_PER_CM = 1440 / 2.54;
export const INDENT_STEP_CM = INDENT_STEP_TWIPS / TWIPS_PER_CM;
/** Where the text of a list's first level stands, and how far its mark hangs out to the left (as on the server). */
export const LIST_BASE_TWIPS = 567;
export const LIST_HANG_TWIPS = 283;
