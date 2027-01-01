// @vitest-environment jsdom
// §1.12 / B06: a submitted work shows the bar and the read-only text of the submitted revision; a failed read says so.
import { webcrypto } from "node:crypto";

import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
const NO_TEAMS = { ok: true, status: 200, body: { state: "disabled" } };
const answer: { value: unknown; opened: unknown; style: unknown; team: unknown; teamDocument: unknown } = {
  value: null, opened: undefined, style: { ok: false, status: 503 }, team: NO_TEAMS, teamDocument: NO_TEAMS };
vi.mock("../../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createApi: () => async (route: string) => {
    calls.push(route);
    if (route === "student.work-team.get") return answer.team;
    if (route === "student.work-team-document.get") return answer.teamDocument;
    return route === "student.text-check-config.get" ? answer.style : route === "evidence.open.post" ? answer.opened : answer.value;
  },
}));

const submissionStyle = vi.hoisted(() => vi.fn());
vi.mock("../../shared/submission-styles", () => ({ readStudentSubmissionStyle: submissionStyle }));

import { slidesRevisionZeroDocument, slidesSnapshotText, type SlidesDocument } from "../../../../../editor-core/src/slides/index";
import { tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { citationStyleText } from "../../editor/citation-styles/messages.hr";
import { submissionStyleHr } from "../../shared/submission-style/messages.hr";
import { SubmittedWork } from "./SubmittedWork";
import { submittedBlocksOf } from "./submitted-text";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOCUMENT = {
  nodes: [
    { type: "heading", id: "a", level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
    { type: "paragraph", id: "b", children: [{ type: "text", text: "Obični ", marks: [] }, { type: "text", text: "podebljano", marks: ["bold"] }, { type: "text", text: "kurziv", marks: ["italic"] }] },
    { type: "bulletItem", id: "c", children: [{ type: "text", text: "Prva stavka", marks: [] }] },
    { type: "bulletItem", id: "d", children: [{ type: "text", text: "Druga stavka", marks: [] }] },
    { type: "quote", id: "e", children: [{ type: "text", text: "Navod", marks: [] }] },
  ],
};

// A slides snapshot is checked byte by byte when it is read. jsdom has no crypto.subtle, and its TextEncoder is Node's,
// whose bytes are not an instance of jsdom's Uint8Array; in a browser both belong to the page.
if (globalThis.crypto?.subtle === undefined) vi.stubGlobal("crypto", webcrypto);
const NodeTextEncoder = TextEncoder;
vi.stubGlobal("TextEncoder", class { encode(text?: string) { return new Uint8Array(new NodeTextEncoder().encode(text)); } });

describe("submittedBlocksOf", () => {
  it("keeps headings, bullet items, quotes and marks", () => {
    const blocks = submittedBlocksOf(DOCUMENT)!;
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "bullet", "bullet", "quote"]);
    expect(blocks[1]!.runs.map((r) => [r.bold, r.italic])).toEqual([[false, false], [true, false], [false, true]]);
  });
  it("is null for something that is not a document", () => {
    expect(submittedBlocksOf({})).toBeNull();
  });
});

describe("SubmittedWork", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (documentId: string | undefined, revision: number | undefined, assignmentId?: string, slides?: boolean, submissionId?: string) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(SubmittedWork, { documentId, revision, assignmentId, slides, submissionId })); });
    return host;
  };

  it("draws the disabled bar and the formatted text of the submitted revision", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 3, document: JSON.stringify(DOCUMENT) } };
    const host = await mount("izmisljeni-rad-0004", 3);
    const buttons = [...host.querySelectorAll('[role="toolbar"] button')] as HTMLButtonElement[];
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(host.querySelector("h2")?.textContent).toBe("Uvod");
    expect(host.querySelector("strong")?.textContent).toBe("podebljano");
    expect(host.querySelector("em")?.textContent).toBe("kurziv");
    expect(host.querySelectorAll("ul li")).toHaveLength(2);
    expect(host.querySelector("blockquote")?.textContent).toBe("Navod");
    expect(host.textContent).toContain("Riječi: ");
  });
  it("escapes a quote or backslash used as the student's own list sign, and ignores a line break (ED-POB-120)", async () => {
    const item = (id: string, marker: string) => ({ type: "bulletItem", id, marker, children: [{ type: "text", text: "Stavka", marks: [] }] });
    const document5 = { schemaVersion: 5, nodes: [item("a", "\""), item("b", "\\"), item("c", "\n")] };
    answer.value = { ok: true, status: 200, body: { revision: 3, document: JSON.stringify(document5) } };
    const host = await mount("izmisljeni-rad-0004", 3);
    const signs = [...host.querySelectorAll<HTMLElement>("ul li")].map((li) => li.style.listStyleType);
    expect(signs).toEqual(['"\\" "', '"\\\\ "', ""]);
  });
  it("shows a parseable document in a read-only editor with the same schema", async () => {
    const valid = {
      schemaVersion: 1,
      nodes: [
        { type: "heading", id: "11111111-1111-4111-8111-111111111111", level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
        { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "podebljano", marks: ["bold"] }] },
      ],
    };
    answer.value = { ok: true, status: 200, body: { revision: 1, document: JSON.stringify(valid) } };
    const host = await mount("izmisljeni-rad-0004", 1);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const surface = host.querySelector('[data-submitted-editor] [contenteditable]');
    expect(surface?.getAttribute("contenteditable")).toBe("false");
    expect(host.querySelector("[data-submitted-editor] strong")?.textContent).toBe("podebljano");
    // The prototype's locked sheet keeps its heading numbers (editor.css:111): ChapterNumbers, display only.
    expect(host.querySelector("[data-submitted-editor] h1, [data-submitted-editor] h2")?.getAttribute("data-chapter-number")).toBeTruthy();
  });
  it("keeps the bar and says it waits for the server when the read fails", async () => {
    answer.value = { ok: false, status: 503, code: "unavailable" };
    const host = await mount("izmisljeni-rad-0004", 3);
    expect(host.querySelector('[role="toolbar"]')).not.toBeNull();
    expect(host.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
    expect(host.querySelector("article")).toBeNull();
  });
  it("does not read without a receipt", async () => {
    const host = await mount(undefined, undefined);
    expect(host.textContent).toContain("trenutačno ne može pročitati");
  });

  // Review: the locked editor must show the citation text and the notes, which the nodes alone render as empty spans.
  const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const noted = () => {
    const tiptap = { type: "doc", attrs: { sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Alfa", given: "A." }], year: 2020, title: "Ogledni naslov", place: "Ogledni grad", publisher: "Ogledni nakladnik" }], cover: null }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "text", text: "Tekst " },
        { type: "citation", attrs: { sourceId: SOURCE, locator: "3" } },
        { type: "footnote", attrs: { text: "Ogledna bilješka koja se mora moći pročitati" } },
      ] },
    ] };
    const out = tiptapToCanonicalV4(tiptap);
    if (!out.ok) throw new Error("fixture does not project");
    return JSON.stringify(out.doc);
  };
  it("draws the citation text and the readable note list in the locked editor (footnote system)", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 2, document: noted() } };
    submissionStyle.mockResolvedValue({ kind: "ready", citationStyle: "fusnote" });
    const host = await mount("izmisljeni-rad-0004", 2, "izmisljeni-zadatak-0001", undefined, "izmisljena-predaja-0001");
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    const notes = host.querySelector("[data-sheet-footnotes]");
    expect(notes?.textContent).toContain("Ogledna bilješka koja se mora moći pročitati");
    expect(notes?.textContent).toContain("Alfa");
    // The citation label plugin is registered: the citation is no longer an empty span.
    expect(host.querySelector("[data-submitted-editor]")?.textContent).toMatch(/\d/);
    answer.style = { ok: false, status: 503 };
  });
  it("lists the plain notes under the locked text also in an author-year style (APA)", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 2, document: noted() } };
    submissionStyle.mockResolvedValue({ kind: "ready", citationStyle: "apa" });
    const host = await mount("izmisljeni-rad-0004", 2, "izmisljeni-zadatak-0001", undefined, "izmisljena-predaja-0001");
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(host.querySelector("[data-sheet-footnotes]")?.textContent).toContain("Ogledna bilješka koja se mora moći pročitati");
    answer.style = { ok: false, status: 503 };
  });
  it("keeps the style of the submission, not the institution's present one (D-332)", async () => {
    const drawn = async (style: unknown) => {
      answer.value = { ok: true, status: 200, body: { revision: 2, document: noted() } };
      answer.style = { ok: true, status: 200, body: { citationStyle: "fusnote" } };
      submissionStyle.mockResolvedValue(style);
      calls.length = 0;
      const host = await mount("izmisljeni-rad-0004", 2, "izmisljeni-zadatak-0001", undefined, "izmisljena-predaja-0001");
      await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
      const label = host.querySelector("[data-cite-label]")?.getAttribute("data-cite-label");
      const text = host.textContent ?? "";
      act(() => root?.unmount()); root = undefined;
      return { label, text };
    };
    const apa = await drawn({ kind: "ready", citationStyle: "apa" });
    expect(submissionStyle.mock.calls[0]!.slice(1)).toEqual(["izmisljeni-zadatak-0001", "izmisljena-predaja-0001"]);
    expect(calls).not.toContain("student.text-check-config.get");
    expect(apa.label).toBe("(Alfa, 2020, str. 3)");
    expect(apa.text).not.toContain(citationStyleText.readFailed);
    for (const kind of ["failed", "signedOut"]) {
      const shown = await drawn({ kind });
      expect(shown.label).toBe("(Alfa, 2020: 3)");
      expect(shown.text).toContain(citationStyleText.readFailed);
    }
    answer.style = { ok: false, status: 503 };
  });
  it("shows no text until the style of the submission is known, so no citation is drawn in another one", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 2, document: noted() } };
    let release: (style: unknown) => void = () => {};
    submissionStyle.mockReturnValue(new Promise((done) => { release = done; }));
    const host = await mount("izmisljeni-rad-0004", 2, "izmisljeni-zadatak-0001", undefined, "izmisljena-predaja-0001");
    await act(async () => { await new Promise((done) => setTimeout(done, 50)); });
    expect(host.querySelector("[data-cite-label]")).toBeNull();
    await act(async () => { release({ kind: "ready", citationStyle: "apa" }); await new Promise((done) => setTimeout(done, 100)); });
    expect(host.querySelector("[data-cite-label]")?.getAttribute("data-cite-label")).toBe("(Alfa, 2020, str. 3)");
  });
  it("says so when the submission is not named, and never takes the institution's present style", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 2, document: noted() } };
    answer.style = { ok: true, status: 200, body: { citationStyle: "apa" } };
    const host = await mount("izmisljeni-rad-0004", 2, "izmisljeni-zadatak-0001");
    await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
    expect(host.querySelector("[data-cite-label]")?.getAttribute("data-cite-label")).toBe("(Alfa, 2020: 3)");
    expect(host.querySelector('[role="status"]')?.textContent).toBe(submissionStyleHr.failed);
    answer.style = { ok: false, status: 503 };
  });
  it("shows the literature list under the locked text without an assignment", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 2, document: noted() } };
    const host = await mount("izmisljeni-rad-0004", 2);
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(host.querySelector("[data-sheet-bibliography]")).not.toBeNull();
    expect(host.querySelector("[data-sheet-bibliography]")?.textContent).toContain("Alfa");
  });

  const SLIDES: SlidesDocument = {
    documentKind: "slides",
    schemaVersion: 1,
    slides: [
      { id: "11111111-1111-4111-8111-111111111111", layout: "title", blocks: [
        { id: "22222222-2222-4222-8222-222222222222", slot: "title", type: "heading", text: "Prezentacija za provjeru" }] },
      { id: "33333333-3333-4333-8333-333333333333", layout: "titleContent", notes: "Bilješka uz drugi slajd", blocks: [
        { id: "44444444-4444-4444-8444-444444444444", slot: "title", type: "heading", text: "Drugi naslov" },
        { id: "55555555-5555-4555-8555-555555555555", slot: "body", type: "list", items: ["Prva stavka", "Druga stavka"] }] },
    ],
  } as SlidesDocument;
  const slidesAnswer = (document: string) => ({ ok: true, status: 200, body: { revision: 5, document, documentKind: "slides", workKind: "slides" } });
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 50)); });

  it("shows the submitted slides, read-only, one slide at a time", async () => {
    answer.value = slidesAnswer(slidesSnapshotText(SLIDES));
    const host = await mount("izmisljeni-rad-0004", 5);
    await settle();
    expect(host.textContent).not.toContain("ne može pročitati");
    expect(host.querySelector("section")?.textContent).toContain("Prezentacija za provjeru");
    const choices = [...host.querySelectorAll("nav button")] as HTMLButtonElement[];
    expect(choices.map((b) => b.getAttribute("aria-current"))).toEqual(["true", null]);
    expect(choices.map((b) => b.dataset.tone)).toEqual(["secondary", "secondary"]);
    act(() => choices[1]!.click());
    expect(choices.map((b) => b.getAttribute("aria-current"))).toEqual([null, "true"]);
    const slide = host.querySelector("section")!;
    expect(slide.textContent).toContain("Drugi naslov");
    expect(slide.textContent).toContain("Bilješka uz drugi slajd");
    expect([...slide.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Prva stavka", "Druga stavka"]);
    // The place in the presentation is the one title; layout, slots and notes are labels of their content.
    expect([...host.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["Slajd 2 od 2"]);
    expect([...slide.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["Drugi naslov"]);
    expect([...slide.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(expect.arrayContaining(["Raspored", "Bilješke govornika"]));
    // Nothing on the page can change the slides, and the text tools and word count do not belong to them.
    expect(host.querySelectorAll("input, textarea, [contenteditable], [role=textbox]")).toHaveLength(0);
    expect(host.querySelectorAll('[role="toolbar"]')).toHaveLength(0);
    expect(host.textContent).not.toContain("Samo za čitanje: rad je predan.");
    expect(host.textContent).not.toContain("Riječi: ");
  });
  it("says so when a submitted slide is empty", async () => {
    answer.value = slidesAnswer(slidesSnapshotText(slidesRevisionZeroDocument()));
    const host = await mount("izmisljeni-rad-0004", 5);
    await settle();
    expect(host.textContent).toContain("Slajd je prazan.");
  });
  it("does not show slides whose record is not in the expected form", async () => {
    answer.value = slidesAnswer(JSON.stringify({ documentKind: "slides", schemaVersion: 1, slides: [{ id: "x" }] }));
    const host = await mount("izmisljeni-rad-0004", 5);
    await settle();
    expect(host.querySelector("section")).toBeNull();
    expect(host.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
  });

  // What the server answers today for a submitted slides work: 503 by revision, the work itself when it is opened.
  const opened = (over: object = {}) => ({ ok: true, status: 200, body: {
    status: "opened", documentId: "izmisljeni-rad-0004", currentRevision: 5, workKind: "slides", submitted: true,
    document: Buffer.from(slidesSnapshotText(SLIDES), "utf8").toString("base64"), ...over } });
  it("reads the submitted slides from the student's own work when the revision cannot be served", async () => {
    answer.value = { ok: false, status: 503, code: "unavailable" };
    answer.opened = opened();
    const host = await mount("izmisljeni-rad-0004", 5, "izmisljeni-zadatak", true);
    await settle();
    expect(host.textContent).not.toContain("ne može pročitati");
    expect(host.querySelector("section")?.textContent).toContain("Prezentacija za provjeru");
  });
  it.each([
    ["another revision", { currentRevision: 6 }],
    ["another work", { documentId: "izmisljeni-rad-0005" }],
    ["a work that is not submitted", { submitted: false }],
    ["a work of another kind", { workKind: "text" }],
  ])("never shows %s as the submitted slides", async (_name, over) => {
    answer.value = { ok: false, status: 503, code: "unavailable" };
    answer.opened = opened(over);
    const host = await mount("izmisljeni-rad-0004", 5, "izmisljeni-zadatak", true);
    await settle();
    expect(host.querySelector("section")).toBeNull();
    expect(host.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
  });
  // A submitted work is opened only when it is the student's own or already the saved document of their team.
  const ok = (body: object) => ({ ok: true, status: 200, body });
  const refused = { ok: false, status: 503, code: "unavailable" };
  const member = (documentMode?: string) => ok({ state: "member", team: { teamId: "izmisljeni-tim", members: [] }, ...(documentMode ? { documentMode } : {}) });
  const ready = (documentId: string) => ok({ state: "ready", documentId, changes: [], notice: "not_authorship_evidence" });
  const withTeam = async (team: unknown, teamDocument: unknown) => {
    Object.assign(answer, { value: refused, opened: opened(), team, teamDocument });
    calls.length = 0;
    const host = await mount("izmisljeni-rad-0004", 5, "izmisljeni-zadatak", true);
    await settle();
    Object.assign(answer, { team: NO_TEAMS, teamDocument: NO_TEAMS });
    return host;
  };
  it.each([
    ["the team has no saved document", member("shared_document"), ok({ state: "none" })],
    ["the saved document of the team is another work", member("shared_document"), ready("izmisljeni-rad-0005")],
    ["the saved document of the team cannot be read", member("shared_document"), refused],
    ["the way the team writes is not known", member(), ok({ state: "disabled" })],
    ["the team cannot be read", refused, ok({ state: "none" })],
  ])("does not open the submitted slides when %s", async (_name, team, teamDocument) => {
    const host = await withTeam(team, teamDocument);
    expect(calls).toContain("student.work-team.get");
    expect(calls).not.toContain("evidence.open.post");
    expect(host.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
  });
  it.each([
    ["the student is in no team", ok({ state: "none", formation: "student_choice", openTeams: [], documentMode: "shared_document" }), refused],
    ["every member writes a part of their own", member("separate_parts"), refused],
    ["the submitted work already is the saved document of the team", member("shared_document"), ready("izmisljeni-rad-0004")],
  ])("reads the submitted slides when %s", async (_name, team, teamDocument) => {
    const host = await withTeam(team, teamDocument);
    expect(host.querySelector("section")?.textContent).toContain("Prezentacija za provjeru");
  });
  it("does not open the work when a text revision cannot be served", async () => {
    answer.value = { ok: false, status: 503, code: "unavailable" };
    answer.opened = opened();
    calls.length = 0;
    const host = await mount("izmisljeni-rad-0004", 5, "izmisljeni-zadatak");
    await settle();
    expect(calls).toContain("work.version.get");
    expect(calls).not.toContain("evidence.open.post");
    expect(host.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
  });
});
