// The student's submitted work with the prototype's own text and comments (tekst.json, taken from it), for `pnpm uzor:usporedi`.
// Every answer is made here, from the contract's examples: no server and no real work.
import { readFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const text = read("./tekst.json");
const vectors = read("../../../../../src/client/migration-contract-vectors.generated.json");
const vector = (route, name) => structuredClone(vectors.find((v) => v.route === route && v.name === name).response.body);

const RECEIPT = vector("student.submission.get", "potvrdeno");
const { submissionId, documentId, assignmentId } = RECEIPT.receipt.payload;
/** The prototype's three submissions; the last one is in force. */
const SENT = ["2026-11-17T10:00:00.000Z", "2026-11-28T10:00:00.000Z", "2026-12-11T13:32:00.000Z"], LAST = SENT.length;
/** A receipt writes its time with six decimals. */
const signed = (revision) => SENT[revision - 1].replace("000Z", "000000Z");
const PAYLOAD = { ...RECEIPT.receipt.payload, revision: LAST, requestedAt: signed(LAST) };
const ANSWERED = "2026-12-18T10:00:00.000Z";
const uuid = (letter, i) => `${letter.repeat(8)}-0000-4000-8000-${String(i).padStart(12, "0")}`;

const blocks = text.chapters.flatMap((c) => c.blocks);
const nodeOf = (id) => uuid("a", blocks.findIndex((b) => b.id === id) + 1);
const node = (id, type, value, extra) => ({ children: [{ marks: [], text: value, type: "text" }], id, ...extra, type });
/** A paragraph a version did not have yet is empty in the prototype. */
const documentOf = (revision) => JSON.stringify({ schemaVersion: 1, nodes: text.chapters.flatMap((c, i) => [
  node(uuid("e", i + 1), "heading", c.title, { level: 2 }),
  ...c.blocks.filter((b) => b.versions[revision - 1]).map((b) => node(nodeOf(b.id), "paragraph", b.versions[revision - 1])),
]) });

const KIND = { ask: "q", good: "praise" };
const anchorOf = ({ block, quote }) => {
  const full = blocks.find((b) => b.id === block).versions[LAST - 1], start = full.indexOf(quote), end = start + quote.length;
  return { nodeId: nodeOf(block), quote, prefix: full.slice(Math.max(0, start - 20), start), suffix: full.slice(end, end + 20), startHint: start, endHint: end };
};
const comments = text.comments.flatMap(({ id, kind, block, quote, body, task, resolved, replies, links = [] }) => {
  const row = { threadId: uuid("b", id), state: resolved ? "resolved" : "open", kind: task ? "must" : KIND[kind] ?? "sugg", createdWindow: ANSWERED, deletedWindow: null };
  return [{ ...row, commentId: uuid("c", id * 10), position: 1, anchor: anchorOf({ block, quote }), also: links.map(anchorOf), authorRole: "teacher", isOwn: false, body },
    // Only a thread's first comment carries its place.
    ...replies.map((r, i) => ({ ...row, commentId: uuid("c", id * 10 + i + 1), position: i + 2, anchor: null, authorRole: r.role, isOwn: r.role === "student", body: r.text }))];
});
const plan = { id: uuid("f", 1), revision: LAST, createdAt: ANSWERED,
  items: text.comments.filter((c) => c.task).map((c, i) => ({ id: uuid("f", 10 + i), position: i + 1, text: c.task, nodeId: nodeOf(c.block), threadId: uuid("b", c.id), steps: [] })) };

const submission = (revision) => ({ kind: "submission", id: revision === LAST ? submissionId : uuid("d", revision), attempt: revision, submissionId: revision === LAST ? submissionId : uuid("d", revision),
  revision, at: SENT[revision - 1], afterDeadline: false, receipt: { ...RECEIPT.receipt, payload: { ...PAYLOAD, submissionId: revision === LAST ? submissionId : uuid("d", revision), revision, requestedAt: signed(revision) } } });
const HISTORY = { ...vector("student.submission-history.get", "history"), events: [1, 2, 3].map(submission) };
const ME = { ...vector("profile.me.get", "student"), displayName: text.student, institution: { slug: "fpzg", displayName: "Fakultet političkih znanosti" } };
const CONCLUSION = "Rad je jasno postavljen i lijepo vodi od pitanja do zaključka. Najviše cijenim to što si povezanost odvojila od uzroka.\n\nZa obranu pripremi kratko objašnjenje uzorka i razloga zbog kojih zaključci vrijede samo za ispitane studente.";

/** @param {"ceka" | "osvrt" | "dorada"} state  the prototype's `?stanje=` */
export async function prepare(page, state) {
  const id = assignmentId, returned = state === "dorada";
  const answers = [
    [/\/student\/assignments\/[^/]+\/submission\/history/, () => HISTORY],
    [/\/student\/assignments\/[^/]+\/submission$/, () => ({ ...RECEIPT, receipt: { ...RECEIPT.receipt, payload: PAYLOAD } })],
    [/\/student\/assignments$/, () => ({ courses: [{ id: uuid("9", 1), name: "Ogledni kolegij", assignments: [{ id, title: text.title, dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false, workType: "master_thesis" }] }] })],
    [/\/me$/, () => ME],
    [/\/student\/assignment-work$/, () => ({ assignments: [{ assignmentId: id, workState: returned ? "in_progress" : "submitted" }] })],
    [/\/works\/[^/]+\/versions\/\d+$/, (r) => {
      const revision = Number(new URL(r.url()).pathname.split("/").at(-1));
      return { ...vector("work.version.get", "submitted-snapshot"), revision, document: documentOf(revision), sameAsSubmitted: true };
    }],
    [/\/comments\/list$/, () => ({ comments })],
    [/\/revision-due$/, () => ({ returned: returned ? { round: 1, revisionDueAt: null, returnedAt: ANSWERED } : null })],
    [/\/revision-plans$/, () => ({ plans: returned ? [plan] : [] })],
    [/\/sealed-self-note$/, () => ({ note: null, readingPlace: null })],
    [/\/reading-place$/, (r) => ({ note: null, readingPlace: r.method() === "DELETE" ? null : { place: r.postDataJSON().place, updatedAt: ANSWERED } })],
    [/\/submissions\/citation-styles$/, () => ({ submissions: HISTORY.events.map((e) => ({ submissionId: e.submissionId, citationStyle: "fpzg" })) })],
    [/\/requirements$/, () => vector("student.assignment-requirements.get", "without-bounds")],
    [/\/student\/mentored-assignments$/, () => vector("student.mentored-assignments.get", "ready-empty")],
    [/\/app-state$/, () => vector("platform.app-state.get", "running-before-any-switch")],
    [/\/profile\/interface-locale$/, () => vector("profile.interface-locale.get", "saved")],
    [/\/auth\/second-factor$/, () => vector("auth.second-factor.get", "read")],
    [/\/settings\/personal$/, () => vector("settings.personal.get", "own-row")],
    [/\/conclusion$/, () => state === "osvrt" ? { text: CONCLUSION, publishedAt: ANSWERED } : [404, vector("student.work-conclusion.get", "not-found")]],
  ];
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const found = answers.find(([pattern]) => pattern.test(path));
    if (!found) { if (process.env.UZOR_ISPIS) console.log("bez odgovora:", route.request().method(), path); return route.fallback(); }
    const body = found[1](route.request());
    return Array.isArray(body) ? route.fulfill({ status: body[0], json: body[1] }) : route.fulfill({ json: body });
  });
  // The page's theme is set by the comparison itself, after the page has opened.
  await page.addInitScript(() => {
    localStorage.setItem("ductus.sheetTheme", "light");
    localStorage.setItem("ductura.home.v1", JSON.stringify({ intro: "done", "intro-teacher": "done", "intro-admin": "done" }));
  });
}