// @vitest-environment jsdom
// WEB-V13-UREDNIK: the branch of WorkEditorPage by kind of work is really mounted: a slides work in
// progress shows the slides editor, an unreadable kind its error with a retry, a text work the
// text editor as before.
import { createElement, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { DEFAULT_PREFERENCES, readPreferences, writePreferences } from "../../../../../src/components/editor/layout-prefs/preferences";
import { messagesHr } from "../../../../../src/lib/i18n/messages.hr";

const ID = "11111111-1111-4111-8111-111111111111";
const kinds: { documentKind?: unknown; noticeFirst?: unknown } = {};
const calls: string[] = [];
const mounted: { noticeAcknowledged?: boolean; startContent?: (id: string) => Promise<readonly unknown[] | null> } = {};
const template: { answer: { ok: boolean; status: number; body?: unknown } } = { answer: { ok: false, status: 404 } };
/** What the server says about the student's team and its document; null is the default "not found". */
const shared: { document: object | null } = { document: null };
/** The two team reads can be held, as on a slow server. */
const held: { ops: readonly string[]; failed: readonly string[] } = { ops: [], failed: [] };
const lifecycle: { workState: "not_started" | "in_progress"; completeStart: (() => void) | null } = { workState: "in_progress", completeStart: null };

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {} }), notFound: () => { throw new Error("notFound"); } }));
// The real top bar (below) reads the host context further down, so the module stays real and only useHost is stood in for.
vi.mock("../context", async (importOriginal) => ({ ...(await importOriginal<object>()), useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  browserTransport: async () => new Response("{}"),
  goToSignIn: () => {},
  startWorkCall: () => () => {
    calls.push("student-work.start.post");
    return new Promise((resolve) => {
      lifecycle.completeStart = () => {
        lifecycle.workState = "in_progress";
        resolve({ ok: true, status: 200, body: { workId: "izmisljeni-novi-rad", rulesVersion: null, language: "hr" } });
      };
    });
  },
  createApi: (options?: object) => async (op: string, request?: unknown) => {
    // The open of the editors goes through the real client, over the transport the test hands it.
    if (op === "evidence.open.post") {
      const real = await vi.importActual<{ createApi: (o?: object) => (id: string, r: unknown) => Promise<unknown> }>("../../../../../src/client/api.ts");
      return real.createApi(options)(op, request);
    }
    calls.push(op);
    if (held.ops.includes(op)) return new Promise(() => {});
    if (held.failed.includes(op)) return { ok: false, status: 503, code: "unavailable" };
    if (op === "student.assignments.get") {
      return { ok: true, status: 200, body: { courses: [{ name: "Kolegij A", assignments: [{ id: ID, title: "Prezentacija", dueAt: "2026-12-01T10:00:00Z", noticeFirst: false, ...kinds }] }] } };
    }
    if (op === "student.assignment-work.get") return { ok: true, status: 200, body: { assignments: [{ assignmentId: ID, workState: lifecycle.workState }] } };
    if (op === "student.assignment-template.get") return template.answer;
    if (op === "student.work-team.get" && shared.document !== null) {
      return { ok: true, status: 200, body: { state: "member", team: { teamId: "izmisljeni-tim", members: [] }, documentMode: "shared_document", documentNotice: "shared_document_members_see_changes" } };
    }
    if (op === "student.work-team-document.get" && shared.document !== null) return { ok: true, status: 200, body: shared.document };
    return { ok: false, status: 404, code: "not_found" };
  },
}));
// The real page's EditorPanelLayout fills the top bar's centre (the tools), which makes it the one bar of the package
// (with the "Mentor" button); the stand-in does the same so the bar under test is the one the student sees.
vi.mock("../../../../../src/components/editor/EditorPageWork.tsx", async () => {
  const { TopBarCenterSlot } = await import("../../../../../src/components/editor/WorkspaceTopBar.tsx");
  return { default: ({ topBar, startContent, noticeAcknowledged }: { topBar?: unknown } & typeof mounted) => { mounted.startContent = startContent; mounted.noticeAcknowledged = noticeAcknowledged; return createElement("div", null, createElement(TopBarCenterSlot.Provider, { value: createElement("div", null, "alati") }, topBar as never), createElement("p", null, "TEKSTNI-UREDNIK")); } };
});
// WEB-V13-DNEVNIK-SINKRONIZACIJA: the slides page now opens a journal session (Web Locks, IndexedDB, the open
// route), which jsdom has none of; the session is stood in for here (it has its own tests in slides/sync) so
// that this test keeps checking what it always checked: which editor the kind of work mounts.
const session: { phase: string; receiptVerified: boolean } = { phase: "ready", receiptVerified: false };
vi.mock("../slides/sync/use-slides-session.ts", async () => {
  const { slidesRevisionZeroDocument } = await import("../../../../editor-core/src/slides/index.ts");
  return {
    useSlidesSession: () => session.phase === "ready"
      ? { phase: "ready", documentId: "dokument-izmisljeni-1", document: slidesRevisionZeroDocument(), readOnly: false, onSteps: () => {},
          snapshot: {
            state: session.receiptVerified ? "SYNCED" : "LOCAL_DURABLE", failure: null, receiptVerified: session.receiptVerified,
            closedBy: null, stopped: false, refused: false,
          } }
      : { phase: session.phase },
  };
});
vi.mock("./work/requirements", () => ({ readWordRange: async () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

beforeAll(() => {
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {},
    addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = host = null;
  for (const key of Object.keys(kinds)) delete (kinds as Record<string, unknown>)[key];
  lifecycle.workState = "in_progress";
  lifecycle.completeStart = null;
  shared.document = null;
  held.ops = held.failed = [];
  calls.length = 0;
  localStorage.clear();
});

async function open() {
  const { WorkEditorPage } = await import("./WorkEditorPage.tsx");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root!.render(createElement(WorkEditorPage, { assignmentId: ID })));
  // The page reads asynchronously: wait until it shows an editor, an error or the text editor.
  for (let n = 0; n < 100 && !/Uređivač slajdova|ne mogu otvoriti|TEKSTNI-UREDNIK|Započni rad/.test(host.innerHTML); n += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
  }
  return host;
}

describe("WorkEditorPage by kind of work", { timeout: 120000 }, () => {
  it.each(["a", "b", "c"] as const)("keeps saved layout %s around a new text work without mounting a document or requiring its provider", async (layout) => {
    lifecycle.workState = "not_started";
    const prefs = { left: { ...DEFAULT_PREFERENCES.left, layout }, right: { ...DEFAULT_PREFERENCES.right, layout } };
    writePreferences(prefs);
    const el = await open();
    expect(el.querySelector("main article")).not.toBeNull();
    expect(el.querySelector("[data-student-replay]")).toBeNull();
    expect(el.querySelector("[data-student-tools] [role=toolbar]")).not.toBeNull();
    expect(el.querySelector(`aside[aria-label="${messagesHr.workspace.structureLabel}"]`)).not.toBeNull();
    expect(el.querySelector(`aside[aria-label="${messagesHr.workspace.panelTabs}"]`)).not.toBeNull();
    expect(el.querySelector('[contenteditable="true"]')).toBeNull();
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
    expect(calls).not.toContain("student-work.start.post");
    expect(readPreferences()).toEqual(prefs);
    for (const ask of el.querySelectorAll<HTMLButtonElement>(".mentor-tab__write, .mentor-tab__ask")) expect(ask.disabled).toBe(true);
  });

  it("opens the same real text host only after the explicit start is confirmed, keeping the in-flight start unique", async () => {
    lifecycle.workState = "not_started";
    const el = await open();
    const start = [...el.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Započni rad")!;
    expect(start).toBeDefined();
    await act(async () => { start.click(); start.click(); });
    expect(calls.filter((op) => op === "student-work.start.post")).toHaveLength(1);
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
    expect(el.querySelector('[contenteditable="true"]')).toBeNull();
    expect(start.getAttribute("aria-disabled")).toBe("true");
    await act(async () => { lifecycle.completeStart!(); });
    for (let n = 0; n < 50 && !el.textContent?.includes("TEKSTNI-UREDNIK"); n += 1) {
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    }
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    expect(el.textContent).not.toContain("Započni rad");
    expect(mounted.noticeAcknowledged).toBe(true);
    expect(mounted.startContent).toBeTypeOf("function");
    expect(calls.filter((op) => op === "student-work.start.post")).toHaveLength(1);
  });

  it.each([["text", undefined], ["slides", "slides"]])("a student who already wrote alone (%s) starts the team's shared work by the button, with the sentence, and only then gets the editor", async (_name, kind) => {
    if (kind) kinds.documentKind = kind;
    // The answer stays "none" also after the start: the start was clicked with the sentence in view, so it is not asked again.
    shared.document = { state: "none" };
    const el = await open();
    const editor = () => /TEKSTNI-UREDNIK|Uređivač slajdova/.test(el.innerHTML);
    expect(editor()).toBe(false);
    expect(el.textContent).toContain("Započinjete zajednički rad: sve što je u njemu, i ono što ste već napisali, vide svi članovi tima.");
    expect(el.textContent).toContain("Zajednički rad još nije započet");
    expect(el.textContent).not.toContain("još ništa nije upisano");
    expect(calls).not.toContain("student-work.start.post");
    const start = [...el.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Započni rad")!;
    await act(async () => { start.click(); });
    await act(async () => { lifecycle.completeStart!(); });
    for (let n = 0; n < 50 && !editor(); n += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(editor()).toBe(true);
    expect(calls.filter((op) => op === "student-work.start.post")).toHaveLength(1);
  });

  it("a team's shared work that is already open goes straight to the editor", async () => {
    shared.document = { state: "ready", documentId: "izmisljeni-dokument", changes: [], notice: "not_authorship_evidence" };
    const el = await open();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    expect(el.textContent).not.toContain("Započni rad");
  });

  it("a team read that never answers does not hold the student's own work", async () => {
    held.ops = ["student.work-team.get"];
    const el = await open();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    expect(calls).toContain("student.work-team.get");
  });

  // The server decides: its 409 `not_started` (contract of evidence.open.post) offers the start instead of an error.
  const refuse = async () => {
    const { openWork } = await import("../../../../../src/client/evidence-ingest.ts");
    await act(async () => { await openWork(ID, async () => Response.json({ status: "not_started" }, { status: 409 })); });
  };
  const until = async (done: () => boolean) => {
    for (let n = 0; n < 100 && !done(); n += 1) await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  };

  it("a work the server refuses to open before it is started offers the start with the team's sentence, not an error", async () => {
    // The page opened the editor because the document was already there when it read; the refusal says otherwise.
    shared.document = { state: "ready", documentId: "izmisljeni-dokument", changes: [], notice: "not_authorship_evidence" };
    const el = await open();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    shared.document = { state: "none" };
    await refuse();
    await until(() => /Započni rad/.test(el.innerHTML));
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
    await until(() => el.textContent!.includes("vide svi članovi tima"));
    expect(el.textContent).toContain("Započinjete zajednički rad: sve što je u njemu, i ono što ste već napisali, vide svi članovi tima.");
    expect([...el.querySelectorAll("[role=alert]")].map((alert) => alert.textContent).join("")).toBe("");
    const start = [...el.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Započni rad")!;
    await act(async () => { start.click(); });
    await act(async () => { lifecycle.completeStart!(); });
    await until(() => el.textContent!.includes("TEKSTNI-UREDNIK"));
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    // Refused again right after the start: the editor keeps its own message, the page does not go round in circles.
    await refuse();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
  });

  // Claims about the content stand only when they were read: a student may have written alone before the team.
  const claimsNothing = (el: HTMLElement) => {
    expect(el.textContent).not.toContain("još ništa nije upisano");
    expect(el.textContent).not.toMatch(/(^|\D)0 riječi/);
    expect([...el.querySelectorAll("button")].map((button) => button.textContent)).toContain("Započni rad");
  };

  it.each(["text", "slides", "spreadsheet"])("a team's work the server lists as not started never says that nothing is written (%s)", async (kind) => {
    kinds.documentKind = kind;
    lifecycle.workState = "not_started";
    shared.document = { state: "none" };
    const el = await open();
    claimsNothing(el);
    expect(el.textContent).toContain("Zajednički rad još nije započet. Započnite ga da biste mogli pisati.");
  });

  it.each([
    ["the team read fails", ["student.work-team.get"], []],
    ["the document read fails", ["student.work-team-document.get"], []],
    ["the team read is late", [], ["student.work-team.get"]],
    ["the document read is late", [], ["student.work-team-document.get"]],
  ])("after a refusal, when %s, the page says only that the team's state is not available and reads it again", async (_name, failed, late) => {
    shared.document = { state: "ready", documentId: "izmisljeni-dokument", changes: [], notice: "not_authorship_evidence" };
    const el = await open();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    shared.document = { state: "none" };
    held.failed = failed;
    held.ops = late;
    await refuse();
    await until(() => /Započni rad/.test(el.innerHTML));
    claimsNothing(el);
    expect(el.textContent).toContain("Stanje tima trenutačno nije dostupno");
    held.failed = held.ops = [];
    const retry = [...el.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent === "Pokušaj ponovno")!;
    await act(async () => { retry.click(); });
    await until(() => el.textContent!.includes("Zajednički rad još nije započet."));
    claimsNothing(el);
    expect(el.textContent).not.toContain("Stanje tima trenutačno nije dostupno");
  });

  it("a new work whose team could not be read claims nothing about its content either", async () => {
    lifecycle.workState = "not_started";
    held.failed = ["student.work-team.get"];
    const el = await open();
    claimsNothing(el);
    expect(el.textContent).toContain("Stanje tima trenutačno nije dostupno");
  });

  it("a refusal without an answer about the team still offers the start, and another work's refusal changes nothing", async () => {
    const el = await open();
    const { openWork } = await import("../../../../../src/client/evidence-ingest.ts");
    await act(async () => { await openWork("22222222-2222-4222-8222-222222222222", async () => Response.json({ status: "not_started" }, { status: 409 })); });
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    await refuse();
    await until(() => /Započni rad/.test(el.innerHTML));
    expect(el.textContent).toContain("Rad još nije započet");
    claimsNothing(el);
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
  });

  it("documentKind slides mounts the slides editor", async () => {
    kinds.documentKind = "slides";
    const el = await open();
    expect(el.querySelector("[aria-label='Uređivač slajdova']")).not.toBeNull();
    expect(el.textContent).not.toContain("TEKSTNI-UREDNIK");
  });
  it("a slides work whose session cannot open says so and shows no editor, not an empty one", async () => {
    kinds.documentKind = "slides";
    session.phase = "unavailable";
    try {
      const el = await open();
      expect(el.textContent).toContain("Spremanje na ovom uređaju nije moguće");
      expect(el.querySelector("[aria-label='Uređivač slajdova']")).toBeNull();
    } finally {
      session.phase = "ready";
    }
  });
  it("a slides work opened in another tab says so and saves nothing", async () => {
    kinds.documentKind = "slides";
    session.phase = "blocked";
    try {
      const el = await open();
      expect(el.textContent).toContain("Dokument je otvoren u drugoj kartici");
      expect(el.querySelector("[aria-label='Uređivač slajdova']")).toBeNull();
    } finally {
      session.phase = "ready";
    }
  });
  it("a kind the client does not know shows the error with a retry, never an editor", async () => {
    kinds.documentKind = "video";
    const el = await open();
    expect(el.textContent).toContain("Slajdovi se ne mogu otvoriti");
    expect(el.querySelector("[aria-label='Uređivač slajdova']")).toBeNull();
    expect([...el.querySelectorAll("button")].some((b) => b.textContent === "Pokušaj ponovno")).toBe(true);
  });
  it("does not grant live publishing when the assignment lacks an explicit notice answer", async () => {
    kinds.noticeFirst = undefined;
    expect((await open()).textContent).toContain("TEKSTNI-UREDNIK");
    expect(mounted.noticeAcknowledged).toBe(false);
  });
  it("opens the assignment's replay in a separate tab and keeps the editor mounted", async () => {
    kinds.documentKind = "text";
    const el = await open();
    const link = el.querySelector('header a[data-student-replay="work"]');
    expect(link?.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${ID}/reprodukcija?promjena=0`);
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toBe("noopener");
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
  });
  it("text, and an answer without the field, keep the text editor", async () => {
    kinds.documentKind = "text";
    expect((await open()).textContent).toContain("TEKSTNI-UREDNIK");
    expect(mounted.noticeAcknowledged).toBe(true);
    act(() => root?.unmount());
    host?.remove();
    delete kinds.documentKind;
    const el = await open();
    expect(el.textContent).toContain("TEKSTNI-UREDNIK");
    expect(el.querySelector("[aria-label='Uređivač slajdova']")).toBeNull();
  });
  it("F4-V17-R01: the text editor is given the template skeleton for a new work, and none when the template is missing", async () => {
    template.answer = { ok: true, status: 200, body: { version: 1, titlePage: ["title"], sections: [{ title: "Uvod", hint: "Opišite temu." }], citationStyle: "fpzg" } };
    await open();
    expect(mounted.startContent).toBeTypeOf("function");
    const blocks = await mounted.startContent!(ID);
    // ED-POCETNI-PAPIR: only the chapters; the title page is the paged cover, not body text.
    expect(blocks?.length).toBe(2);
    expect(blocks?.[0]).toMatchObject({ type: "heading", attrs: { level: 2 } });
    expect(JSON.stringify(blocks)).toContain("Uvod");
    template.answer = { ok: false, status: 404 };
    expect(await mounted.startContent!(ID)).toBeNull();
    template.answer = { ok: false, status: 500 };
    expect(await mounted.startContent!(ID)).toBeNull();
  });
  it("offers comments without a teacher preview on a draft", async () => {
    const el = await open();
    expect(el.querySelector("a[href*='kako-vidi-nastavnik']")).toBeNull();
    const sw = el.querySelector<HTMLButtonElement>("button[data-mentor-switch]");
    expect(sw?.textContent).toContain("Mentor");
    expect(sw?.hasAttribute("aria-pressed")).toBe(false);
  });
  it("F4-V13-R03: the slides editor offers .pptx and PDF, off with the reason until the server confirmed", async () => {
    kinds.documentKind = "slides";
    const el = await open();
    const region = el.querySelector("section[aria-label='Izvoz slajdova']");
    expect(region).not.toBeNull();
    const buttons = [...region!.querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Preuzmi .pptx", "Preuzmi PDF"]);
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(region!.querySelector("[role='note']")?.textContent).toBe("Izvoz je moguć tek kad poslužitelj potvrdi zadnju reviziju slajdova.");
    expect(calls).not.toContain("work.export-slides.get");
  });
  it("F4-V13-R03: with a verified receipt the export buttons are on and the note is gone", async () => {
    kinds.documentKind = "slides";
    session.receiptVerified = true;
    try {
      const region = (await open()).querySelector("section[aria-label='Izvoz slajdova']");
      expect([...region!.querySelectorAll("button")].every((b) => !b.disabled)).toBe(true);
      expect(region!.querySelector("[role='note']")).toBeNull();
    } finally {
      session.receiptVerified = false;
    }
  });
  it("F4-V13-R03: a slides work whose session cannot open offers no export", async () => {
    kinds.documentKind = "slides";
    session.phase = "unavailable";
    try {
      expect((await open()).querySelector("section[aria-label='Izvoz slajdova']")).toBeNull();
    } finally {
      session.phase = "ready";
    }
  });
  it("the slides page has the plain top bar: no text-editor shell switches", async () => {
    kinds.documentKind = "slides";
    const el = await open();
    expect(el.textContent).not.toContain("Samo naslovi");
    expect(el.querySelector("[data-student-replay]")).toBeNull();
  });
});
