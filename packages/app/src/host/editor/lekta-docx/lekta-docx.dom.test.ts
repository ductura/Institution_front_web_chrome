// @vitest-environment jsdom
import { Blob as NodeBlob } from "node:buffer";
import { CompressionStream, DecompressionStream } from "node:stream/web";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { docxOf } from "../../../../../lekta/ductura/docx-proba.mjs";
import { analyzeReport, listProfiles } from "../../../../../lekta/ductura/izvjestaj.mjs";
import { LEKTA } from "../../lekta/izvjestaj/model";
import { LektaDocxCheck } from "./LektaDocxCheck";
import { checkWork, type Steps } from "./run";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// LEKTA-D0 (DAN-1625): an invented work only. The same .docx bytes and the same profile give the same findings here as
// in Lekta's own analysis; the panel adds only where a finding is shown. No request leaves the browser.
const CITED = "Ogledni odlomak tvrdi da se protok vode mjeri svaki sat (Horvat, 2020).";
const WORK = ["Uvod", CITED, "Razrada", "Kovač (2019) opisuje drugi način mjerenja u gradskom vodovodu.", "Zaključak", "Literatura", "Novak, I. (2018). Ogledni naslov. Ogledni časopis, 2(1), 1-2."];
const PROFILE = "fpzg-politologija-zavrsni";

let sent = 0;
let root: Root | null = null;
let host: HTMLElement | null = null;
let bytes: ArrayBuffer;

beforeEach(async () => {
  sent = 0;
  vi.stubGlobal("Blob", NodeBlob);
  vi.stubGlobal("CompressionStream", CompressionStream);
  vi.stubGlobal("DecompressionStream", DecompressionStream);
  vi.stubGlobal("fetch", async () => { sent += 1; return new Response("{}"); });
  vi.stubGlobal("XMLHttpRequest", class { constructor() { sent += 1; } });
  bytes = await (await docxOf(WORK)).arrayBuffer();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const steps = (): Steps => ({
  latest: async () => ({ versionId: "3", savedAt: "2026-12-19T09:30:00Z" }),
  docx: async () => ({ ok: true, blob: new Blob([bytes]) as unknown as globalThis.Blob, snapshotSha256: "s" }),
  rules: async () => ({ kind: "ready", rules: {} as never, faculty: { profileId: PROFILE, packageVersion: "1", citationStyle: null, rules: [] } }),
  lekta: async () => LEKTA,
});
const lektasOwn = () => analyzeReport(new File([bytes], "rad.docx"), PROFILE);

describe("LEKTA-D0 equality", () => {
  it("lists exactly Lekta's findings for the same .docx and profile", async () => {
    expect(listProfiles().some((p) => p.id === PROFILE)).toBe(true);
    const own = await lektasOwn();
    const out = await checkWork({ documentId: "d1", assignmentId: "a1" }, steps(), new AbortController().signal);
    expect(out?.kind).toBe("done");
    if (out?.kind !== "done") return;
    expect(own.issues.length).toBeGreaterThan(0);
    expect(out.findings.map((f) => f.issue)).toEqual(own.issues);
    // The missing reference is shown next to the paragraph Lekta named for it.
    const cite = out.findings.find((f) => f.paragraphs.length > 0 && /Horvat/.test(`${f.issue.title} ${f.issue.detail}`));
    expect(cite).toBeDefined();
    expect(cite!.paragraphs.map((i) => out.paragraphs.find((p) => p.index === i)?.text)).toContain(CITED);
    expect(sent).toBe(0);
  }, 30_000);

  it("shows every finding in the panel, by paragraph and for the whole work, and jumps to the cited paragraph", async () => {
    const own = await lektasOwn();
    const blocks = WORK.map((text, i) => ({ pos: i * 100, text }));
    const editor = { state: { doc: { forEach: (f: (n: { textContent: string }, o: number) => void) => blocks.forEach((b) => f({ textContent: b.text }, b.pos)) } } };
    const onJump = vi.fn();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(LektaDocxCheck, { editor: editor as never, documentId: "d1", assignmentId: "a1", onJump, steps: steps() })); });
    const run = [...host.querySelectorAll("button")].find((b) => b.textContent === "Provjeri rad")!;
    await act(async () => { run.click(); });
    await vi.waitFor(() => expect(host!.querySelectorAll("[data-lekta-finding]").length).toBeGreaterThan(0), { timeout: 30_000 });
    const shown = [...host.querySelectorAll("[data-lekta-finding] > b")].map((b) => b.textContent);
    expect(shown).toHaveLength(own.issues.length);
    expect([...shown].sort()).toEqual(own.issues.map((i) => i.title).map((t) => shown.find((s) => s!.endsWith(`: ${t}`))).sort());
    expect(host.textContent).toContain("Za cijeli rad");
    const go = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Idi na odlomak: Ogledni odlomak"))!;
    await act(async () => { go.click(); });
    expect(onJump).toHaveBeenCalledWith(100);
    expect(sent).toBe(0);
  }, 30_000);

  it("goes to the block of every kind of finding that has a place", async () => {
    const texts = ["Prvi odlomak", "Drugi odlomak", "Treći odlomak"];
    const editor = { state: { doc: { forEach: (f: (n: { textContent: string }, o: number) => void) => texts.forEach((t, i) => f({ textContent: t }, i * 100)) } } };
    const found = (title: string, more: object) => ({ severity: "warning", category: "structure", title, detail: "", ...more });
    const listed = found("Popis", { paragraphs: [1] });
    const named = found("Opis", { detail: "odlomak 2: x" });
    const older = found("Detalji", {});
    const report = {
      issues: [listed, named, older],
      checks: [{ id: "structure.heading.word-styles", issue: older }],
      details: { headingStructure: { candidates: [{ paragraphIndex: 3 }] } },
      preview: { paragraphs: texts.map((text, i) => ({ index: i + 1, text })) },
    };
    const onJump = vi.fn();
    const fake = { ...steps(), lekta: async () => ({ ...LEKTA, analyze: async () => report as never }) };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(LektaDocxCheck, { editor: editor as never, documentId: "d-mjesta", assignmentId: "a1", onJump, steps: fake })); });
    await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === "Provjeri rad")!.click(); });
    await vi.waitFor(() => expect(host!.querySelectorAll("[data-lekta-finding]")).toHaveLength(3), { timeout: 30_000 });
    for (const b of [...host.querySelectorAll("button")].filter((x) => x.textContent?.startsWith("Idi na odlomak"))) await act(async () => { b.click(); });
    expect(onJump.mock.calls.map((c) => c[0])).toEqual([0, 100, 200]);
    expect(host.textContent).not.toContain("Za cijeli rad");
  }, 30_000);

  it("keeps the findings when the window closes for a jump and opens again", async () => {
    const editor = { state: { doc: { forEach: (f: (n: { textContent: string }, o: number) => void) => WORK.forEach((t, i) => f({ textContent: t }, i * 100)) } } };
    const analyze = vi.fn(LEKTA.analyze);
    const once = { ...steps(), lekta: async () => ({ ...LEKTA, analyze }) };
    const props = { editor: editor as never, documentId: "d-ostaje", assignmentId: "a1", onJump: () => {}, steps: once };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(LektaDocxCheck, props)); });
    await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === "Provjeri rad")!.click(); });
    await vi.waitFor(() => expect(host!.querySelectorAll("[data-lekta-finding]").length).toBeGreaterThan(0), { timeout: 30_000 });
    expect(host.textContent).toMatch(/Provjereno stanje spremljeno na poslužitelju .*2026.*, profil \S/);
    const count = host.querySelectorAll("[data-lekta-finding]").length;
    act(() => root!.unmount());
    root = createRoot(host);
    await act(async () => { root!.render(createElement(LektaDocxCheck, props)); });
    expect(host.querySelectorAll("[data-lekta-finding]")).toHaveLength(count);
    expect(analyze).toHaveBeenCalledTimes(1);
  }, 30_000);

  it("waits for the last changes to reach the server before it checks", async () => {
    const latest = vi.fn(steps().latest);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(LektaDocxCheck, { editor: {} as never, documentId: "d-ceka", assignmentId: "a1", onJump: () => {}, onServer: false, steps: { ...steps(), latest } })); });
    await act(async () => { [...host!.querySelectorAll("button")].find((b) => b.textContent === "Provjeri rad")!.click(); });
    expect(host.textContent).toContain("Zadnje izmjene još nisu spremljene na poslužitelju");
    expect(latest).not.toHaveBeenCalled();
  });
});
