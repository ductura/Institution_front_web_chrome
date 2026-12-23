import { EARLIER, id, teacherSubmitted } from "./teacher-submitted";
import { submitted } from "./submitted-work";
import type { Page } from "./test";

const at = "2026-12-20T12:00:00.000Z";
const comment = (n: number, nodeId: string, quote: string, body: string) => ({
  threadId: id(n), commentId: id(n), position: 1, authorRole: "teacher", isOwn: true, body, state: "open",
  createdWindow: at, deletedWindow: null, revision: EARLIER, anchor: { nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length } });

/** The same work with two comments written on its first submission, a chapter already read, a next work and one saved comment. */
export async function teacherReturns(page: Page) {
  const saved = await teacherSubmitted(page);
  saved.read = [id(1)];
  await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [
    comment(121, id(13), "Vrt opstaje kada", "Može li zaključak biti kraći?"),
    comment(111, id(3), "Zajednički vrtovi", "Tko se sve ovdje susreće?"),
  ] } }));
  await page.route("**/api/v1/teacher/works/" + submitted.documentId, (route) => route.fulfill({ json: {
    documentId: submitted.documentId, studentId: submitted.principalId, studentName: "Ivana Ogledna",
    assignmentId: submitted.assignmentId, state: "predano", prevDocumentId: null, nextDocumentId: id(700),
  } }));
  await page.route("**/api/v1/teacher/comment-bank", (route) => route.fulfill({ json: { entries: [
    { id: id(801), kind: "must", text: "Navedite izvor ove tvrdnje.", label: "Izvor", category: null, createdAt: at },
    { id: id(802), kind: "praise", text: "Jasno izložena teza.", label: null, category: null, createdAt: at },
  ] } }));
  await page.route("**/api/v1/teacher/comment-bank/**", (route) => route.fulfill({ status: 204 }));
  return saved;
}
