// @vitest-environment jsdom
// PIL-K-RAZGOVOR: the student's interview page and the outcomes of a send, mounted in jsdom. The work's
// document and the host are stubbed; the port is a test double. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { interviewMessages as text } from "./messages.hr";
import { readOfPreparation, type InterviewPort, type InterviewRead, type InterviewWrite } from "./port";
import StudentInterview from "./StudentInterview";

const work = vi.hoisted(() => ({ current: null as unknown }));
const missing = vi.hoisted(() => vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }));
vi.mock("next/navigation", () => ({ notFound: missing, useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("../other", () => ({ useWorkDocument: () => work.current }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
const { default: StudentInterviewPage } = await import("./StudentInterviewPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const READY: InterviewRead = {
  kind: "ready", workTitle: null, slot: null, heldAt: null, attachments: [], explanations: [],
  questions: [{ id: "q1", paragraphRef: null, text: "Koje si ogledne izvore koristila?" }],
};
const DRAFT = "Ogledno objašnjenje.";

function portWith(write: () => Promise<InterviewWrite>, reads: InterviewRead[] = [READY]) {
  let n = 0;
  const read = vi.fn(async () => reads[Math.min(n++, reads.length - 1)]!);
  const explain = vi.fn(write);
  return { read, explain, port: { read, explain } satisfies InterviewPort };
}

describe("StudentInterview in the browser", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; work.current = null; missing.mockClear(); });

  const render = async (node: ReturnType<typeof h>) => { await act(async () => { root?.render(node); }); };
  const type = async (value: string) => {
    if (!host.querySelector("textarea")) await act(async () => { host.querySelector<HTMLButtonElement>("button[aria-expanded]")!.click(); });
    const area = host.querySelector("textarea") as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
      area.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const sendButton = () => [...host.querySelectorAll("button")].find((b) => !b.hasAttribute("aria-expanded") && (b.textContent === text.send || b.textContent === text.sending)) as HTMLButtonElement;

  it("matches the teacher's references and keeps an answer with its question when the list changes", async () => {
    const at = "2026-11-20T10:00:00.000Z";
    const question = (id: string, paragraphRef: string | null) => ({
      id, paragraphRef, questionText: "Kako ste to provjerili?", createdAt: at, mine: false,
    });
    const first = { ...question("first", "7"), criterion: { rubricVersion: 7, criterionId: "private_id", title: "Obrada podataka" } };
    const second = { ...question("second", "p-3"), criterion: { rubricVersion: 0, criterionId: "method", title: "workingCriteria.method" } };
    const general = question("general", null);
    const preparation = {
      invitedAt: at, heldOn: null, appointment: null, questions: [first, general, second],
      explanations: [{ id: "answer", questionId: second.id, text: DRAFT, createdAt: at }],
    };
    const { port } = portWith(async () => ({ kind: "unavailable" }));
    const show = async (data: Parameters<typeof readOfPreparation>[0], key: string) => {
      await render(h(StudentInterview, { key, port, documentId: "doc-1", initial: readOfPreparation(data) }));
      return [...host.querySelectorAll("ol > li")];
    };
    expect(await show({ ...preparation, invitedAt: null }, "hidden")).toHaveLength(0);
    expect(host.textContent).not.toContain(second.questionText);
    expect(host.textContent).not.toContain("p-3");
    expect(host.textContent).not.toMatch(/Obrada podataka|Metoda i analiza/u);
    const rows = await show(preparation, "invited");
    expect(rows[0]!.textContent).not.toContain("Kriterij");
    expect(rows[1]!.textContent).toContain("Kriterij „Obrada podataka” iz rubrike (verzija 7)");
    expect(rows[2]!.textContent).toContain("Kriterij „Metoda i analiza” iz zadane rubrike");
    expect(host.textContent).not.toMatch(/workingCriteria|private_id/u);
    const labels = ["Opće pitanje", "Odlomak 7", "p-3"];
    expect(rows.map(row => row.querySelector("p")?.textContent)).toEqual(labels);
    expect(host.querySelector("textarea")).toBeNull();
    expect(rows.map(row => row.textContent?.includes(DRAFT))).toEqual([false, false, true]);
    for (const [i, row] of rows.entries()) {
      const open = row.querySelector<HTMLButtonElement>("button[data-opens]")!;
      const about = `${labels[i]}, ${second.questionText}`;
      expect(open.textContent).toContain(about);
      await act(async () => open.click());
      expect(host.querySelectorAll("textarea")).toHaveLength(1);
      const area = row.querySelector("textarea")!;
      expect(area.labels?.[0]?.textContent).toContain(about);
      expect(document.activeElement).toBe(area);
    }
    const changed = await show({ ...preparation, questions: [second, first] }, "reload");
    expect(changed.map(row => row.querySelector("p")?.textContent)).toEqual(["p-3", "Odlomak 7"]);
    expect(changed.map(row => row.textContent?.includes(DRAFT))).toEqual([true, false]);
  });

  it("EF-172: the student reads the same moment of the recording as the teacher", async () => {
    const at = "2026-11-20T10:00:00.000Z";
    const question = { id: "q", paragraphRef: null, questionText: "Kako ste to provjerili?", createdAt: at, mine: false, atRevision: 12 };
    const preparation = { invitedAt: at, heldOn: null, appointment: null, questions: [question], explanations: [] };
    const { port } = portWith(async () => ({ kind: "unavailable" }));
    await render(h(StudentInterview, { port, documentId: "doc-1", replayHref: "/r", initial: readOfPreparation(preparation) }));
    expect([...host.querySelectorAll("a")].find((a) => a.textContent === "Na snimci")?.getAttribute("href")).toBe("/r?iz=history&verzija=12");
  });

  it("removes the previous document's questions while checking the next invitation", async () => {
    const port: InterviewPort = {
      read: async id => id === "doc-1" ? READY : new Promise<InterviewRead>(() => {}),
      explain: vi.fn(),
    };
    const page = (documentId: string) => {
      work.current = { kind: "document", assignmentId: "zadatak-1", documentId };
      return h(StudentInterviewPage, { assignmentId: "zadatak-1", port });
    };
    await render(page("doc-1"));
    expect(host.textContent).toContain(READY.questions[0]!.text);
    await render(page("doc-2"));
    expect(host.textContent).not.toContain(READY.questions[0]!.text);
  });

  it("keeps the clicked button focusable and busy while the server has not answered, then announces the outcome", async () => {
    let answer!: (w: InterviewWrite) => void;
    const { port } = portWith(() => new Promise((resolve) => { answer = resolve; }));
    await render(h(StudentInterview, { port, documentId: "doc-1" }));
    const status = host.querySelector('[role="status"]');
    expect(status?.textContent).toBe("");
    await type(DRAFT);
    sendButton().focus();
    await act(async () => { sendButton().click(); });
    expect(sendButton().textContent).toBe(text.sending);
    expect(sendButton().getAttribute("aria-disabled")).toBe("true");
    expect(sendButton().disabled).toBe(false);
    expect(document.activeElement).toBe(sendButton());
    expect(host.textContent).not.toContain(text.sent);
    await act(async () => { answer({ kind: "saved", explanation: { id: "e1", questionId: "q1", text: DRAFT } }); });
    expect(host.querySelector('[role="status"]')).toBe(status);
    expect(status?.textContent).toBe(text.sent);
    expect(host.textContent).toContain(DRAFT);
  });

  it.each([[true, text.closedSystemError], [false, text.closedNoSystemError]])("shows how the question was closed and still takes an answer (system error %s)", async (systemError, cause) => {
    const at = "2026-12-29T10:00:00.000Z";
    const asked = { id: "q1", paragraphRef: null, questionText: "Kako ste to provjerili?", createdAt: at, mine: false };
    const reason = "Zapis nije stigao $& zbog prekida veze.";
    const read = readOfPreparation({
      invitedAt: at, heldOn: null, appointment: null, explanations: [],
      questions: [{ ...asked, closing: { closedAt: at, systemError, reason } }, { ...asked, id: "q2" }],
    });
    const { port, explain } = portWith(async () => ({ kind: "saved", explanation: { id: "e1", questionId: "q1", text: DRAFT } }), [read]);
    await render(h(StudentInterview, { port, documentId: "doc-1" }));
    const [closed, open] = host.querySelectorAll("ol > li");
    expect(closed?.textContent).toContain("Nastavnik je zatvorio pitanje (29.12.2026. u 11:00).");
    expect(closed?.textContent).toContain(cause);
    expect(closed?.textContent).toContain(`Razlog: ${reason}`);
    expect(open?.textContent).not.toContain("Razlog");
    await type(DRAFT);
    await act(async () => { sendButton().click(); });
    expect(explain).toHaveBeenCalledWith("doc-1", { questionId: "q1", text: DRAFT });
  });

  it("opens one explanation field at a time on touch and keeps the draft of a closed one", async () => {
    const { port } = portWith(async () => ({ kind: "unavailable" }));
    await render(h(StudentInterview, { port, documentId: "doc-1" }));
    const rows = () => [...host.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")];
    expect(host.querySelector("textarea")).toBeNull();
    await type(DRAFT);
    await act(async () => { rows()[0]!.click(); });
    expect(host.querySelectorAll("textarea")).toHaveLength(1);
    expect(rows()).toHaveLength(1);
    await act(async () => { rows()[0]!.click(); });
    expect(host.querySelector("textarea")!.value).toBe(DRAFT);
    await act(async () => { host.querySelector("textarea")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(host.querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(rows()[0]);
  });

  it("a send answered 401 goes to sign-in, 404 to not found, and 403 reads the talk again", async () => {
    const signedOut = vi.fn();
    const first = portWith(async () => ({ kind: "signedOut" }));
    await render(h(StudentInterview, { port: first.port, documentId: "doc-1", onSignedOut: signedOut }));
    await type(DRAFT);
    await act(async () => { sendButton().click(); });
    expect(signedOut).toHaveBeenCalled();

    const gone = vi.fn();
    const second = portWith(async () => ({ kind: "notFound" }));
    await render(h(StudentInterview, { key: "b", port: second.port, documentId: "doc-1", onNotFound: gone }));
    await type(DRAFT);
    await act(async () => { sendButton().click(); });
    expect(gone).toHaveBeenCalled();

    const third = portWith(async () => ({ kind: "notInvited" }), [READY, { kind: "notInvited" }]);
    await render(h(StudentInterview, { key: "c", port: third.port, documentId: "doc-1" }));
    await type(DRAFT);
    await act(async () => { sendButton().click(); });
    expect(third.read).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain(text.notInvited);
  });

  it("hides the question and criterion during the renewed read after 403, retaining the draft", async () => {
    const linked = { ...READY, questions: [{ ...READY.questions[0]!, criterionLabel: "Kriterij iz rubrike" }] };
    let finish!: (value: InterviewRead) => void;
    const port: InterviewPort = {
      explain: async () => ({ kind: "notInvited" }),
      read: () => new Promise((resolve) => { finish = resolve; }),
    };
    await render(h(StudentInterview, { port, documentId: "doc-1", initial: linked }));
    await type(DRAFT);
    expect(host.textContent).toContain("Kriterij iz rubrike");
    await act(async () => { sendButton().click(); });
    expect(host.textContent).not.toContain("Kriterij iz rubrike");
    expect(host.textContent).not.toContain(READY.questions[0]!.text);
    await act(async () => { finish(READY); });
    expect(host.textContent).not.toContain("Kriterij iz rubrike");
    expect(host.querySelector("textarea")?.value).toBe(DRAFT);
  });

  it("the page shows its own states of the work, and a missing work as not found", async () => {
    const { port } = portWith(async () => ({ kind: "unavailable" }));
    const page = (key: string) => h(StudentInterviewPage, { key, assignmentId: "zadatak-1", port });
    work.current = { kind: "notStarted" };
    await render(page("a"));
    expect(host.textContent).toContain(text.notStarted);
    expect(host.textContent).not.toContain("reprodukcij");
    work.current = { kind: "unavailable" };
    await render(page("b"));
    expect(host.textContent).toContain(text.notSubmitted);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    work.current = { kind: "document", assignmentId: "zadatak-1", documentId: "doc-1" };
    await render(page("c"));
    expect(host.textContent).toContain(READY.questions[0]!.text);
    work.current = { kind: "notFound" };
    await expect(render(page("d"))).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
