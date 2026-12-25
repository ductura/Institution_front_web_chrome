// @vitest-environment jsdom
// The student's submitted work: the exact submitted snapshot on the prototype's screen, without a writing session.
import { act, createElement, Fragment, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const STYLES = "student.assignment-submission-citation-styles.get";
const api = vi.hoisted(() => ({ calls: [] as Array<{ operation: string; input: unknown }>, answer: null as unknown, styles: null as unknown, rest: {} as Record<string, unknown> }));
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (operation: string, input: unknown) => {
    api.calls.push({ operation, input });
    if (operation === STYLES) return api.styles;
    return operation === "work.version.get" ? api.answer : api.rest[operation] ?? { ok: false, status: 404, code: "not_found" };
  },
}));

import vectors from "../../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { replayEntry } from "../../../shared/replay-entry/entry";
import { submissionStyleHr } from "../../../shared/submission-style/messages.hr";
import type { AfterSubmission } from "./read";
import StudentSubmitted from "./StudentSubmitted";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOCUMENT = {
  schemaVersion: 1,
  nodes: [
    { type: "heading", id: "11111111-1111-4111-8111-111111111112", level: 2, children: [{ type: "text", text: "Ogledni uvod", marks: [] }] },
    { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "Sačuvani prvi odlomak.", marks: [] }] },
    { type: "heading", id: "33333333-3333-4333-8333-333333333333", level: 2, children: [{ type: "text", text: "Ogledni zaključak", marks: [] }] },
    { type: "paragraph", id: "44444444-4444-4444-8444-444444444444", children: [{ type: "text", text: "Sačuvani završni odlomak.", marks: ["bold"] }] },
  ],
};
const workOf = (revision: number): AfterSubmission => {
  const submitted = { submissionId: `predaja-${revision}`, documentId: "izmisljeni-predani-rad", revision, at: "2026-11-08T21:30:00.000Z" };
  return { submitted, versions: [submitted], standing: "waiting", conclusion: null, due: null, threads: [], tasks: [], unread: [] };
};

let root: Root;
let host: HTMLDivElement;
const openJournal = vi.fn(() => { throw new Error("A submitted work must not open IndexedDB"); });

/** Everything beside the text can be read, and the teacher has not answered yet. */
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const READ = {
  "student.submission-history.get": ok({ ...vectors.find((v) => v.route === "student.submission-history.get" && v.name === "history")!.response.body, events: [] }),
  "work.revision-due.get": ok({ returned: null }), "work.revision-plans.get": ok({ plans: [] }), "collaboration.comments.post": ok({ comments: [] }),
};
const AGAIN = "Ni ovaj put nije sve učitano. Pokušaj ponovno malo kasnije.";
const notice = () => host.querySelector("#notice")!.textContent;
const retry = () => act(async () => { host.querySelector<HTMLButtonElement>('#material [data-act="osvjezi"]')!.click(); });

beforeEach(() => {
  api.calls.length = 0;
  api.rest = {};
  api.answer = { ok: true, status: 200, body: { revision: 7, document: JSON.stringify(DOCUMENT) } };
  api.styles = { ok: true, status: 200, body: { submissions: [{ submissionId: "predaja-7", citationStyle: "apa" }] } };
  openJournal.mockClear();
  onSignedOut.mockClear();
  vi.stubGlobal("indexedDB", { open: openJournal });
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

const paper = () => host.querySelector("#material");
const text = () => [...host.querySelectorAll("#material [data-p]")].map((p) => p.textContent);
async function until(done: () => boolean) {
  for (let n = 0; n < 60 && !done(); n += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
}
const onSignedOut = vi.fn();
async function mount(work: AfterSubmission, replayHref: string | null = null, strict = false) {
  await act(async () => root.render(createElement(strict ? StrictMode : Fragment, null, createElement(StudentSubmitted, {
    key: work.submitted.submissionId, assignmentId: "11111111-1111-4111-8111-111111111111", work, title: "Ogledni predani rad",
    byline: { kind: "Esej", institution: "Ogledni fakultet", author: "Ana Ogledna" }, replayHref, worksHref: "/radovi",
    onSignedOut, onContinue: () => {}, more: createElement("p", { id: "uz-predaju" }, "Potvrđena uputa."),
  }))));
}
function expectNoWriting() {
  expect(host.querySelector('[contenteditable="true"], [contenteditable="plaintext-only"]')).toBeNull();
  expect(openJournal).not.toHaveBeenCalled();
  // The list of comments is a read that the API names with .post.
  const listed = (input: unknown) => (input as { params?: { action?: string } }).params?.action === "list";
  expect(api.calls.filter(({ operation, input }) => !operation.endsWith(".get") && !(operation === "collaboration.comments.post" && listed(input)))).toEqual([]);
}

describe("the student's submitted work", () => {
  it("shows the submitted revision as our engine drew it, with its chapters and word count", async () => {
    await mount(workOf(7));
    await until(() => paper()?.querySelector("[data-p] strong") != null);
    expect(api.calls.filter(({ operation }) => operation === "work.version.get")).toEqual([
      { operation: "work.version.get", input: { params: { documentId: "izmisljeni-predani-rad", revision: "7" }, query: {}, body: undefined } },
    ]);
    expect(text()).toEqual(["Sačuvani prvi odlomak.", "Sačuvani završni odlomak."]);
    expect(paper()!.querySelector("[data-p] strong")!.textContent).toBe("Sačuvani završni odlomak.");
    expect([...host.querySelectorAll("#rail .fr-chlink")].map((b) => b.textContent)).toEqual(["01Ogledni uvod", "02Ogledni zaključak"]);
    expectNoWriting();
  });

  it("drops the previous paper while a new submission is loading", async () => {
    await mount(workOf(7));
    await until(() => text().length === 2);
    api.answer = new Promise(() => {});
    await mount(workOf(8));
    expect(text()).toEqual([]);
    expect(host.querySelector("[data-submitted-editor]")).toBeNull();
    expectNoWriting();
  });

  it("keeps a text that only the plain renderer can read", async () => {
    api.answer = { ok: true, status: 200, body: { revision: 7, document: JSON.stringify({ schemaVersion: 1,
      nodes: [{ type: "paragraph", id: "legacy-paragraph", children: [{ type: "text", text: "Sačuvani tekst bez potpunih oznaka.", marks: [] }] }] }) } };
    await mount(workOf(7));
    await until(() => text().length > 0);
    expect(text()).toEqual(["Sačuvani tekst bez potpunih oznaka."]);
    expect(host.querySelector("#bar")!.textContent).toContain("5 riječi");
    expectNoWriting();
  });

  it("says that the text cannot be read and reads it again on request", async () => {
    const readable = api.answer;
    api.answer = { ok: false, status: 503, code: "unavailable" };
    api.rest = READ;
    await mount(workOf(7));
    await until(() => host.querySelector("#material [role=alert]") !== null);
    expect(paper()!.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
    await retry();
    await until(() => notice() !== "");
    expect(notice()).toBe(AGAIN);
    expect(paper()!.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
    api.answer = readable;
    await retry();
    await until(() => text().length === 2);
    expect(host.querySelector("#material [role=alert]")).toBeNull();
    expect(notice()).toBe("");
    expectNoWriting();
  });

  it("says that the text failed again also when the state of the work has come meanwhile", async () => {
    api.answer = { ok: false, status: 503, code: "unavailable" };
    api.rest = READ;
    await mount({ ...workOf(7), standing: null, unread: ["due"] });
    await until(() => host.querySelector("#material [role=alert]") !== null);
    const before = host.querySelector("#notice");
    await retry();
    await until(() => notice() !== "");
    expect(host.querySelector("#notice")).not.toBe(before);
    expect(notice()).toBe(AGAIN);
    expect(paper()!.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
  });

  it("keeps the place to go on from on the server, and does not offer it when it could not be read", async () => {
    await mount(workOf(7));
    await until(() => text().length === 2);
    const bookmark = () => host.querySelector<HTMLButtonElement>('#bar [data-act="bookmark"]');
    expect(bookmark()).toBeNull();
    act(() => root.unmount());
    root = createRoot(host);

    const nodeId = "22222222-2222-4222-8222-222222222222", state = (place: unknown) => ok({ note: null, readingPlace: place });
    const kept = state({ place: { nodeId, offset: 0 }, updatedAt: "2026-12-24T10:00:00.000Z" });
    api.rest = { ...READ, "work.sealed-self-note.get": state(null), "work.reading-place.put": kept, "work.reading-place.delete": state(null) };
    await mount(workOf(7));
    await until(() => text().length === 2 && bookmark() !== null);
    const writes = () => api.calls.filter(({ operation }) => operation.startsWith("work.reading-place"));
    expect(writes()).toEqual([]);
    const press = (command: string) => act(async () => { host.querySelector<HTMLButtonElement>(`[data-act^="${command}"]`)!.click(); });
    await press("bookmark");
    await press("mark:");
    const marked = writes()[0]!.input as { params: unknown; body: { place: { nodeId: string } } };
    expect(marked.params).toEqual({ documentId: "izmisljeni-predani-rad" });
    expect(DOCUMENT.nodes.map((n) => n.id)).toContain(marked.body.place.nodeId);
    expect(notice()).toBe("Mjesto za nastavak označeno.");
    expect(bookmark()!.getAttribute("aria-label")).toBe("Nastavi čitati ili promijeni oznaku");

    api.rest = { ...api.rest, "work.reading-place.delete": { ok: false, status: 503, code: "unavailable" } };
    await press("bookmark");
    await press("unmark");
    expect(notice()).toBe("Oznaka nije spremljena. Pokušaj ponovno.");
    expect(bookmark()!.getAttribute("aria-label")).toBe("Nastavi čitati ili promijeni oznaku");
  });

  it("opens the rest of the submission in its own window, and only then", async () => {
    await mount(workOf(7));
    await until(() => text().length === 2);
    expect(document.querySelector("#uz-predaju")).toBeNull();
    await act(async () => { host.querySelector<HTMLButtonElement>('#mast [data-act="menu"]')!.click(); });
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-act="more"]')!.click(); });
    expect(document.querySelector("dialog[open] #uz-predaju")!.textContent).toBe("Potvrđena uputa.");
    await act(async () => { document.querySelector<HTMLButtonElement>('dialog[open] button[aria-label="Zatvori"]')!.click(); });
    expect(document.querySelector("#uz-predaju")).toBeNull();
    await act(async () => { host.querySelector<HTMLButtonElement>('#mast [data-act="view:receipt"]')!.click(); });
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>("#material .fr-option")].at(-1)!.click(); });
    expect(document.querySelector("dialog[open] #uz-predaju")).not.toBeNull();
  });

  const cited = () => {
    const sourceId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
    api.answer = { ok: true, status: 200, body: { revision: 7, document: JSON.stringify({ schemaVersion: 2,
      sources: [{ id: sourceId, type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }], year: 2019, title: "Ogledna knjiga", place: "Zagreb", publisher: "Ogledna naklada" }],
      nodes: [{ type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "Navedena tvrdnja ", marks: [] }, { type: "citation", sourceId }] }] }) } };
  };
  const styles = (...submissions: Array<[string, string]>) => ({ ok: true, status: 200, body: { submissions: submissions.map(([submissionId, citationStyle]) => ({ submissionId, citationStyle })) } });
  const styleNotice = () => host.querySelector("#standing")?.textContent ?? "";

  it("cites in the style of the submission shown, found by its identifier", async () => {
    cited();
    api.styles = styles(["predaja-6", "apa"], ["predaja-7", "ieee"]);
    await mount(workOf(7));
    await until(() => text().some((t) => t!.includes("[1]")));
    expect(text()[0]).toBe("Navedena tvrdnja [1]");
    expect(styleNotice()).toBe("");
    expect(api.calls.filter(({ operation }) => operation === STYLES)).toHaveLength(1);
    expectNoWriting();
  });

  it.each([
    ["the style cannot be read", { ok: false, status: 503, code: "unavailable" }],
    ["the submission has no style in the answer", styles(["predaja-6", "ieee"])],
    ["the app does not know the style", styles(["predaja-7", "izmisljeni-stil"])],
  ])("shows the default style and says so when %s", async (_, answer) => {
    cited();
    api.styles = answer;
    await mount(workOf(7));
    await until(() => text().some((t) => t!.includes("(Oglednić, 2019)")) && styleNotice() !== "");
    expect(text()[0]).toBe("Navedena tvrdnja (Oglednić, 2019)");
    expect(styleNotice()).toBe(submissionStyleHr.failed);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("shows no citation until the style is known, then says that it could not be read", async () => {
    cited();
    let answer = (_: unknown) => {};
    api.styles = new Promise((resolve) => { answer = resolve; });
    await mount(workOf(7));
    await until(() => api.calls.some(({ operation }) => operation === STYLES));
    await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
    expect(host.textContent).not.toContain("Navedena tvrdnja");
    await act(async () => answer({ ok: false, status: 503, code: "unavailable" }));
    await until(() => text().some((t) => t!.includes("(Oglednić, 2019)")));
    expect(styleNotice()).toBe(submissionStyleHr.failed);
  });

  it("goes back to the kept place only once the text is drawn in its style, also when the style could not be read", async () => {
    let answer = (_: unknown) => {};
    api.styles = new Promise((resolve) => { answer = resolve; });
    const nodeId = "44444444-4444-4444-8444-444444444444";
    api.rest = { ...READ, "work.sealed-self-note.get": ok({ note: null, readingPlace: { place: { nodeId, offset: 0 }, updatedAt: "2026-12-24T10:00:00.000Z" } }) };
    const bookmark = () => host.querySelector<HTMLButtonElement>('#bar [data-act="bookmark"]');
    await mount(workOf(7));
    await until(() => api.calls.some(({ operation }) => operation === "work.sealed-self-note.get"));
    await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
    expect(text()).toEqual([]);
    expect(bookmark()).toBeNull();
    await act(async () => answer({ ok: false, status: 503, code: "unavailable" }));
    await until(() => text().length === 2 && bookmark() !== null && styleNotice() !== "");
    expect(styleNotice()).toBe(submissionStyleHr.failed);
    expect(bookmark()!.getAttribute("aria-label")).toBe("Nastavi čitati ili promijeni oznaku");
    await act(async () => bookmark()!.click());
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-act="resume"]')!.click(); });
    expect(host.querySelector("#material .targeted")!.textContent).toContain("Sačuvani završni odlomak.");
  });

  it("asks for a new sign-in when the session ended before the style was read", async () => {
    api.styles = { ok: false, status: 401, code: "unauthenticated" };
    await mount(workOf(7));
    await until(() => onSignedOut.mock.calls.length > 0);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(styleNotice()).toBe("");
  });

  describe("the replay of a comment's paragraph", () => {
    const FIRST = "22222222-2222-4222-8222-222222222222", LAST = "44444444-4444-4444-8444-444444444444";
    type Thread = AfterSubmission["threads"][number];
    const thread = (id: string, block: string, quote: string): Thread => ({
      id, number: 1, state: "open", revision: 7, anchor: { nodeId: block as NonNullable<Thread["anchor"]>["nodeId"], quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length },
      comments: [{ id: "c-" + id, role: "teacher", isOwn: false, body: "Primjedba " + id, createdWindow: "2026-11-09T10:00:00.000Z", deletedWindow: null }],
    });
    const commented = (): AfterSubmission => ({ ...workOf(7), threads: [thread("nit-1", FIRST, "Sačuvani"), thread("nit-2", LAST, "Sačuvani"), thread("nit-3", LAST, "Sačuvani")] });
    const popup = () => host.querySelector("dialog.fr-dialog[open]");
    const PAGE = "/student/radni-prostor/1/reprodukcija";
    const open = async (search: string, replayHref: string | null = PAGE + "?promjena=0&predano=7") => {
      window.history.replaceState(null, "", "/rad" + search);
      // Twice started, as in development: the comment has to stay open.
      await mount(commented(), replayHref, true);
      await until(() => text().length === 2);
      await act(async () => { await new Promise((done) => setTimeout(done, 50)); });
    };

    it("opens the submitted version at the paragraph, and its way back opens the same comment", async () => {
      await open("");
      expect(popup()).toBeNull();
      await act(async () => host.querySelector<HTMLButtonElement>(`[data-act="at:${LAST}"]`)!.click());
      const link = popup()!.querySelector('[data-kom="nit-3"] a')!.getAttribute("href")!;
      expect(link).toBe(`${PAGE}?odlomak=${LAST}&nit=nit-3&predano=7`);
      const { target, backHref } = replayEntry(link.slice(link.indexOf("?")), "/rad", "student");
      expect(target).toEqual({ kind: "paragraph", id: LAST });

      act(() => root.unmount());
      root = createRoot(host);
      await open(backHref.slice("/rad".length));
      expect([...popup()!.querySelectorAll("[data-kom]")].map((n) => n.getAttribute("data-kom"))).toEqual(["nit-2", "nit-3"]);
      expect(document.activeElement).toBe(popup()!.querySelector('[data-kom="nit-3"] a'));
      expectNoWriting();
    });

    it.each([
      ["a comment that is not in this work", `?odlomak=${LAST}&nit=tudja`],
      ["a comment that stands at another paragraph", `?odlomak=${FIRST}&nit=nit-3`],
      ["a repeated name", `?odlomak=${LAST}&nit=nit-3&nit=nit-2`],
    ])("opens nothing for %s", async (_, search) => {
      await open(search);
      expect(popup()).toBeNull();
    });

    const shown = () => [...(popup()?.querySelectorAll("[data-kom]") ?? [])].map((n) => n.getAttribute("data-kom"));
    const start = async (search: string, work: AfterSubmission) => {
      window.history.replaceState(null, "", "/rad" + search);
      await mount(work, PAGE + "?promjena=0&predano=7");
    };
    const settled = () => act(async () => { await new Promise((done) => setTimeout(done, 50)); });

    it("marks the comment's passage in the text", async () => {
      await open(`?odlomak=${FIRST}&nit=nit-1`);
      expect([...host.querySelectorAll("#material .fr-hit")].map((n) => n.textContent)).toEqual(["Sačuvani"]);
      expect(host.querySelector(`#material .targeted [data-p="${FIRST}"]`)).not.toBeNull();
    });

    it("comes back to a resolved comment, beside the open ones of its paragraph", async () => {
      const work = commented();
      await start(`?odlomak=${LAST}&nit=nit-2`, { ...work, threads: work.threads.map((t) => (t.id === "nit-2" ? { ...t, state: "resolved" } : t)) });
      await until(() => popup() !== null);
      expect(shown()).toEqual(["nit-2", "nit-3"]);
      expect(document.activeElement).toBe(popup()!.querySelector('[data-kom="nit-2"] a'));
    });

    it("comes back to a further passage of a comment", async () => {
      const work = commented(), further = thread("nit-1", LAST, "Sačuvani završni").anchor!;
      await start(`?odlomak=${LAST}&nit=nit-1`, { ...work, threads: [{ ...work.threads[0]!, also: [further] }] });
      await until(() => popup() !== null);
      expect(shown()).toEqual(["nit-1"]);
      expect(host.querySelector("#material .fr-hit")!.textContent).toBe("Sačuvani završni");
    });

    it("opens nothing when the passage no longer reads as the comment quotes it", async () => {
      await start(`?odlomak=${LAST}&nit=nit-1`, { ...workOf(7), threads: [thread("nit-1", LAST, "Nema toga"), thread("nit-2", LAST, "Sačuvani")] });
      await until(() => text().length === 2);
      await settled();
      expect(popup()).toBeNull();
    });

    it("waits for a text that could not be read at first", async () => {
      const readable = api.answer;
      api.answer = { ok: false, status: 503, code: "unavailable" };
      await start(`?odlomak=${LAST}&nit=nit-3`, commented());
      await until(() => host.querySelector("#material [role=alert]") !== null);
      await settled();
      expect(popup()).toBeNull();
      api.answer = readable;
      // The rest of the work stays as it was read.
      api.rest = { "collaboration.comments.post": new Promise(() => {}) };
      await retry();
      await until(() => popup() !== null);
      expect(shown()).toEqual(["nit-2", "nit-3"]);
    });

    it("waits for comments that could not be read at first, and opens one only once", async () => {
      const id = "aaaaaaaa-0000-4000-8000-000000000001";
      const row = { ...thread(id, LAST, "Sačuvani"), threadId: id, commentId: "bbbbbbbb-0000-4000-8000-000000000001", position: 1, authorRole: "teacher", isOwn: false, body: "Primjedba", createdWindow: "2026-11-09T10:00:00.000Z", deletedWindow: null };
      const again = () => act(async () => { host.querySelector<HTMLButtonElement>('#rail [data-act="osvjezi"]')!.click(); });
      await start(`?odlomak=${LAST}&nit=${id}`, { ...workOf(7), unread: ["history", "comments"] });
      await until(() => text().length === 2);
      await settled();
      expect(popup()).toBeNull();
      // The history still fails, so the screen keeps offering another read.
      api.rest = { ...READ, "student.submission-history.get": { ok: false, status: 503, code: "unavailable" }, "collaboration.comments.post": ok({ comments: [row] }) };
      await again();
      await until(() => popup() !== null);
      expect(shown()).toEqual([id]);

      act(() => popup()!.querySelector<HTMLButtonElement>('[data-act="dismiss"]')!.click());
      const before = host.querySelector("#rail");
      api.rest["student.work-conclusion.get"] = ok({ text: "Dobro.", publishedAt: "2026-12-01T10:00:00.000Z" });
      await again();
      await until(() => host.querySelector(".st-vrh b")?.textContent === "Osvrt je stigao");
      await settled();
      expect(host.querySelector("#rail")).not.toBe(before);
      expect(popup()).toBeNull();
    });

    it("has no link when there is no replay", async () => {
      await open(`?odlomak=${LAST}&nit=nit-3`, null);
      expect(popup()!.querySelector('[data-kom="nit-3"]')).not.toBeNull();
      expect(popup()!.querySelector("[data-kom] a")).toBeNull();
    });
  });
});
