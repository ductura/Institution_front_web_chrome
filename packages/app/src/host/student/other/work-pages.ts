// NAZ-ULOGE-ADRESE: the student's pages under one work that find the work's document
// (useWorkDocument). The page is the last piece of its address, so a sign-in on any
// of them returns to the page itself; a name outside this list does not type-check.
export const WORK_DOCUMENT_PAGES = ["dnevnik-pristupa", "reprodukcija", "podrijetlo-teksta", "razgovor-o-radu", "podudarnost", "komentari"] as const;

export type WorkDocumentPage = (typeof WORK_DOCUMENT_PAGES)[number];

/** The work's own address (the editor), without the app's base. */
export const workPath = (assignmentId: string) => `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;

/** One of the work's pages, without the app's base. */
export const workPagePath = (assignmentId: string, page: WorkDocumentPage) => `${workPath(assignmentId)}/${page}`;
