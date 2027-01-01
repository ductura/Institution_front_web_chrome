import { describe, expect, it } from "vitest";

import { LITERATURE } from "../../../submitted/engine-sheet";
import { aboutOf, chaptersOf, publishedLeads, readerDataOf } from "./data";
import type { AfterSubmission } from "./read";

const block = (id: string, kind: "heading" | "paragraph", text: string, level = 2) => ({ id, kind, level, runs: [{ text }] }) as never;

it("makes a chapter of every highest heading and of the derived list of literature", () => {
  const blocks = [block("p0", "paragraph", "Prije"), block("h1", "heading", "Uvod"), block("p1", "paragraph", "Tekst"), block("h2", "heading", "Podnaslov", 3)];
  expect(chaptersOf(blocks, ["p0", "h1", "p1", "h2", LITERATURE])).toEqual([
    { title: "", blocks: ["p0"] }, { title: "Uvod", blocks: ["p1", "h2"] }, { title: "Literatura", blocks: [LITERATURE] },
  ]);
  // A work that ends with its own chapter "Literatura" keeps one.
  expect(chaptersOf([block("h1", "heading", "Literatura")], ["h1", LITERATURE])).toEqual([{ title: "Literatura", blocks: [LITERATURE] }]);
});

it("places a comment at every passage the server sends and leaves out one that is no longer there", () => {
  const anchor = (nodeId: string, quote: string) => ({ nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length });
  const submitted = { submissionId: "s", documentId: "d", revision: 3, at: "2026-12-11T13:32:00Z" };
  const thread = { id: "t", number: 1, state: "open", anchor: anchor("p1", "Prvi"), revision: 3, also: [anchor("p2", "Drugi"), anchor("p2", "Obrisano")], comments: [] };
  const work = { submitted, versions: [submitted], standing: "waiting", conclusion: null, due: null, threads: [thread], tasks: [], unread: [] } as never;
  const data = readerDataOf(work, new Map([[3, [block("p1", "paragraph", "Prvi"), block("p2", "paragraph", "Drugi")]]]), [], { title: "Rad", byline: {} });
  expect(data.comments[0]!.also).toEqual([{ block: "p2", start: 0, end: 5, quote: "Drugi" }]);
});
it("signs a comment with who wrote it and about when", () => {
  const said = (id: string, role: string) => ({ id, role, body: "Tekst", createdWindow: "2026-12-11T06:20:00Z" });
  const thread = { id: "t", number: 1, state: "open", anchor: null, revision: 3, also: [], comments: [said("c1", "teacher"), said("c2", "student")] };
  const submitted = { submissionId: "s", documentId: "d", revision: 3, at: "2026-12-11T05:00:00Z" };
  const work = { submitted, versions: [submitted], standing: "waiting", published: null, conclusion: null, due: null, threads: [thread], tasks: [], unread: [] } as never;
  const comment = readerDataOf(work, new Map(), [], { title: "Rad", byline: {} }).comments[0]!;
  expect(comment.by).toMatch(/^Nastavnik, 11\. prosinca 2026\. oko \d\d:20$/);
  expect(comment.replies![0]!.who).toMatch(/^Ti, .* oko \d\d:20$/);
  expect(aboutOf(work)).toContain("već je komentirao");
});
describe("one sentence on where the work stands", () => {
  const submitted = { submissionId: "s", documentId: "d", revision: 3, at: "2026-12-11T13:32:00Z" };
  const work = (more: Partial<AfterSubmission>): AfterSubmission => ({ submitted, versions: [submitted], standing: "waiting", published: null, conclusion: null, due: null, threads: [], tasks: [], unread: [], ...more });
  const published = { kind: "grade", publishedAt: "2026-12-20T10:00:00Z", grade: "dobar (3)" } as const;
  const due = (returnedAt: string) => ({ standing: "rework", due: { round: 1, revisionDueAt: null, returnedAt } }) as const;

  it("says the published grade in place of the wait", () => {
    expect(aboutOf(work({}))).toContain("Nastavnik ga čita");
    expect(aboutOf(work({ published }))).toMatch(/^Radna ocjena: dobar \(3\)\. Objavljeno 20\. prosinca 2026\./);
    expect(aboutOf(work({ published }))).not.toContain("Nastavnik ga čita");
  });
  it("lets the later of the grade and the rework lead", () => {
    expect(publishedLeads(work({ published, ...due("2026-12-19T10:00:00Z") }))).toBe(true);
    expect(publishedLeads(work({ published, ...due("2026-12-21T10:00:00Z") }))).toBe(false);
    expect(aboutOf(work({ published, ...due("2026-12-21T10:00:00Z") }))).toContain("vratio rad na doradu");
  });
  it("claims neither a grade nor the wait when the grade could not be read", () => {
    const said = aboutOf(work({ unread: ["published"] }));
    expect(said).toContain("Trenutačno nije moguće provjeriti je li ocjena objavljena.");
    expect(said).not.toContain("Nastavnik ga čita");
  });
});
