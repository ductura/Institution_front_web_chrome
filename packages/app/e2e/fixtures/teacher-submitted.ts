import { createHash } from "node:crypto";

import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { teacherLiveHeaders, submitted, submittedWork } from "./submitted-work";
import type { Page } from "./test";

// A new submitted work with the blocks a real one has, and a stand-in for the teacher's own notes, reading marks and letter.
export const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const run = (text: string) => [{ type: "text", text, marks: [] }];
export const PASSAGE = "Zajednički vrtovi okupljaju susjede koji se inače ne bi upoznali.";
export const WORK = {
  schemaVersion: 4, sources: [], nodes: [
    { type: "heading", id: id(1), level: 1, children: run("Uvod") },
    { type: "paragraph", id: id(2), children: run("Rad opisuje gradske vrtove kao mjesto susreta u kvartu. Pitanje je što održava takav prostor nakon prve godine.") },
    { type: "paragraph", id: id(3), children: run(PASSAGE) },
    { type: "heading", id: id(4), level: 1, children: run("Kako vrt traje") },
    { type: "heading", id: id(5), level: 2, children: run("Dogovor o radu") },
    { type: "paragraph", id: id(6), children: run("U opisanim primjerima ponavljaju se tri dogovora.") },
    { type: "orderedItem", id: id(7), children: run("Raspored zalijevanja") },
    { type: "orderedItem", id: id(8), children: run("Zajednički alat") },
    { type: "bulletItem", id: id(9), children: run("Sastanak jednom mjesečno") },
    { type: "quote", id: id(10), children: run("Vrt je onoliko živ koliko su živi dogovori oko njega.") },
    { type: "table", id: id(11), header: true, stripes: false, landscape: false, rows: [["Vrt", "Članova"], ["Sjever", "24"], ["Jug", "17"]], title: "Ogledni vrtovi" },
    { type: "heading", id: id(12), level: 1, children: run("Zaključak") },
    { type: "paragraph", id: id(13), children: run("Vrt opstaje kada posao nije ovisan o jednoj osobi.") },
  ],
};

/** The same work with one source, cited in its last paragraph: the text goes on after the citation. */
export const CITED = {
  ...WORK, sources: [{ id: id(600), type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019, title: "Ogledna knjiga o kompostu", place: "Zagreb", publisher: "Ogledna naklada" }],
  nodes: WORK.nodes.map((node) => (node.id === id(13)
    ? { ...node, children: [...run("Vrt opstaje "), { type: "citation", sourceId: id(600) }, ...run(" kada posao nije ovisan o jednoj osobi.")] } : node)),
};

/** The first submission of the same work, with another opening paragraph. */
export const EARLIER = submitted.revision - 4;
const EARLIER_WORK = { ...WORK, nodes: WORK.nodes.map((node) => (node.id === id(3) ? { ...node, children: run("Vrtovi okupljaju susjede.") } : node)) };

type Note = Record<string, unknown> & { id: string; rev: number };

/** `style`: the citation style this submission was made in; the first submission had another one. `null`: the styles cannot be read. */
export async function teacherSubmitted(page: Page, { work = WORK, style = "fpzg" }: { work?: typeof WORK | typeof CITED; style?: string | null } = {}) {
  await submittedWork(page);
  const snapshot = canonicalizeJcs(work), at = "2026-12-20T12:00:00.000Z";
  const base = "**/api/v1/teacher/works/" + submitted.documentId;
  const saved = { versionsRead: [] as number[], notes: [] as Note[], read: [] as string[], letter: { draft: null as null | { text: string; rev: number; updatedAt: string }, published: null as null | Record<string, unknown> } };
  await page.route("**/api/v1/teacher/works/" + submitted.documentId + "/live", (route) => route.fulfill({ contentType: "application/json", body: snapshot,
    headers: teacherLiveHeaders(`"${createHash("sha256").update(snapshot).digest("hex")}"`, submitted.revision, 2) }));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill({ json: { courses: [{ id: id(400), name: "Akademsko pisanje", academicYear: "2026/2027",
    aiPolicy: "prohibited", aiLevelKey: "prohibited", assignments: [{ id: submitted.assignmentId, title: "Gradski vrtovi u kvartu", workType: "seminar_paper",
      opensAt: "2026-10-01T08:00:00.000Z", dueAt: "2026-12-21T22:59:00.000Z", currentVersion: 1, enrolledStudents: 14, requestKey: id(401) }] }] } }));
  await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [
    { threadId: id(101), commentId: id(101), position: 1, authorRole: "teacher", isOwn: true, body: "Što održava ovaj okvir u praksi?", state: "open",
      createdWindow: at, deletedWindow: null, revision: submitted.revision,
      anchor: { nodeId: id(3), quote: "okupljaju susjede", prefix: "Zajednički vrtovi ", suffix: " koji se inače", startHint: 18, endHint: 35 } },
    { threadId: id(101), commentId: id(102), position: 2, authorRole: "student", isOwn: false, body: "Dodan je primjer rasporeda.", state: "open",
      createdWindow: at, deletedWindow: null, revision: submitted.revision, anchor: null },
  ] } }));
  await page.route(`**/api/v1/teacher/assignments/${submitted.assignmentId}/students/${submitted.principalId}/submission-history`, (route) => route.fulfill({ json: { events: [
    { kind: "submission", id: id(501), attempt: 1, submissionId: id(502), revision: EARLIER, at: "2026-12-10T12:00:00.000Z", afterDeadline: false, receipt: null },
    { kind: "submission", id: id(503), attempt: 2, submissionId: submitted.submissionId, revision: submitted.revision, at, afterDeadline: false, receipt: null },
  ] } }));
  await page.route(base + "/submissions/citation-styles", (route) => (style === null ? route.fulfill({ status: 503, json: {} }) : route.fulfill({ json: { submissions: [
    { submissionId: id(502), citationStyle: style === "apa" ? "ieee" : "apa" }, { submissionId: submitted.submissionId, citationStyle: style },
  ] } })));
  await page.route(base + "/submission-versions/" + EARLIER, (route) => {
    saved.versionsRead.push(EARLIER);
    return route.fulfill({ json: { revision: EARLIER, round: 1, current: false, document: canonicalizeJcs(EARLIER_WORK) } });
  });
  await page.route(base + "/submission-versions/*/reading-progress", (route) => {
    if (route.request().method() === "PUT") saved.read = route.request().postDataJSON().chapters;
    return route.fulfill({ json: { chapters: saved.read.map((nodeId) => ({ nodeId, readAt: at })) } });
  });
  await page.route(base + "/revisions/*/text-notes", (route) => {
    if (route.request().method() !== "POST") return route.fulfill({ json: { notes: saved.notes } });
    const note = { ...route.request().postDataJSON(), id: id(200 + saved.notes.length), revision: submitted.revision, rev: 1, createdAt: at, updatedAt: at };
    saved.notes.push(note);
    return route.fulfill({ status: 201, json: note });
  });
  await page.route(base + "/text-notes/*", (route) => {
    const note = saved.notes.find((item) => route.request().url().endsWith(item.id))!;
    Object.assign(note, route.request().postDataJSON(), { rev: note.rev + 1 });
    return route.fulfill({ json: note });
  });
  await page.route(base + "/conclusion/draft", (route) => {
    if (route.request().method() === "PUT") saved.letter.draft = { text: route.request().postDataJSON().text, rev: (saved.letter.draft?.rev ?? 0) + 1, updatedAt: at };
    return route.fulfill({ json: saved.letter });
  });
  await page.route(base + "/conclusion/packages", (route) => {
    const published = { id: id(300), version: 1, text: saved.letter.draft!.text, publishedAt: at, contentSha256: "a".repeat(64) };
    saved.letter.published = published;
    return route.fulfill({ json: { draft: saved.letter.draft, published, package: published } });
  });
  return saved;
}

export const submittedPath = `/aplikacija/nastavnik/rad/${encodeURIComponent(submitted.documentId)}?prikaz=predano`;
