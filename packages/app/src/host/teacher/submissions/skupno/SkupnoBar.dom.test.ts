// @vitest-environment jsdom
// NF-N-SKUPNO-WEB on both screens: checkboxes, the bar, the dialog with the names and the consequence, and the
// outcome per student. The selection leaves only with the server's answer (B-6). Invented people only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BASE } from "../../../../bases";
import { HostContext, type HostValue } from "../../../context";
import CourseStudents from "../../n04/CourseStudents";
import type { SubmissionsRead, TeacherSubmissionsPort, VersionRead } from "../../../../../../../src/client/teacher-submissions.ts";
import TeacherSubmissions from "../TeacherSubmissions";
import { submissionsMessages } from "../messages.hr";
import { objavaMessages } from "../objava/messages.hr";
import type { SkupnoOutcome, SkupnoRequest } from "./contract";
import { skupnoMessages as t } from "./messages.hr";
import type { SkupnoPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
const HOST = { base: BASE, page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000cc";
const RECEIPT_A = "00000000-0000-4000-8000-000000000022";
const RECEIPT_B = "00000000-0000-4000-8000-000000000023";
const NAMES = { [A]: "Šime Novak", [B]: "Ana Kovač" };
const ROWS: SubmissionsRead = { kind: "ready", rows: [
  { studentId: A, documentId: "doc-a", revision: 1, late: false, requestedMinute: "2026-12-15T21:30:00.000Z" },
  { studentId: B, documentId: "doc-b", revision: 1, late: false, requestedMinute: "2026-12-15T22:00:00.000Z" },
] };

describe("bulk actions over a selection", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const button = (label: string, within: ParentNode = document) => [...within.querySelectorAll("button")].find((b) => b.textContent === label);
  const box = (name: string) => document.querySelector<HTMLInputElement>(`input[type=checkbox]`
    + `[id]`) && [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].find((i) => i.closest("label")?.textContent === name);
  const fill = async (el: Element | null | undefined, value: string) => {
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
      el!.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    });
  };
  const field = (label: string) => [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))?.parentElement?.querySelector("input,textarea,select");

  function skupno(answer: (request: SkupnoRequest) => SkupnoOutcome) {
    const send = vi.fn(async (request: SkupnoRequest) => answer(request));
    const port: SkupnoPort = { send, targets: async (_, ids) => new Map(ids.map(documentId => [documentId,
      { documentId, revision: 1, submissionId: documentId === "doc-a" ? RECEIPT_A : RECEIPT_B }])) };
    return { port, send };
  }
  const done = (request: SkupnoRequest): SkupnoOutcome => ({ kind: "odgovor", items: request.ids.map((id) => ({ id, outcome: "done" as const })) });

  async function mountSubmissions(port: SkupnoPort, list: TeacherSubmissionsPort["list"] = async () => ROWS, workHref?: (documentId: string) => string) {
    const read: TeacherSubmissionsPort = { list, open: async (): Promise<VersionRead> => ({ kind: "nepoznato" }) };
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(TeacherSubmissions, { port: read, assignmentId: ASSIGNMENT, names: NAMES, skupno: port, workHref }))); });
  }

  it("has no checkboxes and no bar without the port", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(TeacherSubmissions, { port: { list: async () => ROWS, open: async (): Promise<VersionRead> => ({ kind: "nepoznato" }) }, assignmentId: ASSIGNMENT, names: NAMES }))); });
    expect(document.querySelector("input[type=checkbox]")).toBeNull();
    expect(document.querySelector("[data-testid=skupno-bar]")).toBeNull();
  });

  it("keeps the actions off until somebody is chosen; the count is announced", async () => {
    const { port } = skupno(done);
    await mountSubmissions(port);
    expect(button(t.extend)?.disabled).toBe(true);
    expect(document.querySelector("[data-testid=skupno-count]")?.getAttribute("role")).toBe("status");
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(0));
    await click(box(t.selectOne("Ana Kovač")));
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(1));
    expect(button(t.extend)?.disabled).toBe(false);
    await click(box(t.selectAll));
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(2));
  });

  it("publishes comments: names alphabetical and the consequence first, then the outcome, and the selection goes", async () => {
    const { port, send } = skupno(done);
    await mountSubmissions(port);
    await click(box(t.selectAll));
    await click(button(t.publish));
    expect(send).not.toHaveBeenCalled();
    const names = [...document.querySelectorAll("[data-testid=skupno-names] li")].map((li) => li.textContent);
    expect(names).toEqual(["Ana Kovač", "Šime Novak"]);
    expect(document.querySelector("dialog")?.textContent).toContain(t.consequence.publish);
    await click(button(t.send.publish, document.querySelector("dialog")!));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({ op: "publish", assignmentId: ASSIGNMENT, ids: ["doc-b", "doc-a"] });
    const lines = [...document.querySelectorAll("[data-testid=skupno-result] li")].map((li) => li.textContent);
    expect(lines).toEqual([`Ana Kovač: ${t.doneLine("publish")}`, `Šime Novak: ${t.doneLine("publish")}`]);
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(0));
  });

  it("keeps the selection and sends the same key again when the outcome is not known", async () => {
    let first = true;
    const { port, send } = skupno((request) => { if (first) { first = false; return { kind: "nepoznato" }; } return done(request); });
    await mountSubmissions(port);
    await click(box(t.selectOne("Ana Kovač")));
    await click(button(t.publish));
    await click(button(t.send.publish, document.querySelector("dialog")!));
    expect(document.querySelector("dialog")?.textContent).toContain(t.unknown);
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(1));
    await click(button(t.send.publish, document.querySelector("dialog")!));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].requestKey).toBe(send.mock.calls[0]![0].requestKey);
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(0));
  });

  // Fills whatever the action asks for, and reads the same fields back.
  const FIELDS: Record<SkupnoRequest["op"], readonly (readonly [string, string])[]> = {
    extend: [[t.dueLabel, "21. 12. 2030. 23:59"], [t.reasonLabel, "technical"]],
    return: [[t.commentLabel, "Dopunite zaključak."], [t.revisionDueLabel, "22. 12. 2030. 12:00"]],
    publish: [],
  };
  const fillAll = async (op: SkupnoRequest["op"]) => { for (const [label, value] of FIELDS[op]) await fill(field(label), value); };
  const filled = (op: SkupnoRequest["op"]) => FIELDS[op].map(([label]) => [label, (field(label) as HTMLInputElement).value]);
  const sendIt = (op: SkupnoRequest["op"]) => click(button(t.send[op], document.querySelector("dialog")!));
  const cancel = () => click(button(t.cancel, document.querySelector("dialog")!));
  const answers = (...first: SkupnoOutcome[]) => skupno((request) => first.shift() ?? done(request));

  it.each(["extend", "return", "publish"] as const)("%s: closing and reopening after an unknown outcome repeats the same request", async (op) => {
    const { port, send } = answers({ kind: "nepoznato" });
    await mountSubmissions(port);
    await click(box(t.selectOne("Ana Kovač")));
    await click(button(t[op]));
    await fillAll(op);
    await sendIt(op);
    await cancel();
    await click(button(t[op]));
    expect(filled(op)).toEqual(FIELDS[op]);
    await sendIt(op);
    expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
    // The server answered, so the same action afterwards is a new one.
    await click(button(t.close, document.querySelector("dialog")!));
    await click(box(t.selectOne("Ana Kovač")));
    await click(button(t[op]));
    expect(filled(op)).toEqual(FIELDS[op].map(([label]) => [label, ""]));
    await fillAll(op);
    await sendIt(op);
    expect(send).toHaveBeenCalledTimes(3);
    expect(send.mock.calls[2]![0].requestKey).not.toBe(send.mock.calls[0]![0].requestKey);
  });

  it("keeps the key when the retry is refused, because the first attempt may still have been written", async () => {
    const { port, send } = answers({ kind: "nepoznato" }, { kind: "session-expired" });
    await mountSubmissions(port);
    await click(box(t.selectOne("Ana Kovač")));
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await click(button(t.extend));
      if (attempt === 0) await fillAll("extend");
      await sendIt("extend");
      if (attempt < 2) await cancel();
    }
    expect(send.mock.calls.map(([request]) => request)).toEqual(Array(3).fill(send.mock.calls[0]![0]));
  });

  it("gives other content or other people a new key after an unknown outcome", async () => {
    const { port, send } = answers({ kind: "nepoznato" }, { kind: "nepoznato" });
    await mountSubmissions(port);
    await click(box(t.selectOne("Ana Kovač")));
    await click(button(t.extend));
    await fillAll("extend");
    await sendIt("extend");
    await cancel();
    await click(button(t.extend));
    await fill(field(t.dueLabel), "23. 12. 2030. 23:59");
    await sendIt("extend");
    await cancel();
    await click(box(t.selectOne("Šime Novak")));
    await click(button(t.extend));
    expect(filled("extend")).toEqual(FIELDS.extend.map(([label]) => [label, ""]));
    await fillAll("extend");
    await sendIt("extend");
    expect(new Set(send.mock.calls.map(([request]) => request.requestKey)).size).toBe(3);
  });

  it("extends the deadline only with a new deadline and a reason, and says who was skipped", async () => {
    const { port, send } = skupno((request) => ({ kind: "odgovor", items: request.ids.map((id, i) => (i === 0 ? { id, outcome: "skipped" as const, reason: "not_later" as const } : { id, outcome: "done" as const })) }));
    await mountSubmissions(port);
    await click(box(t.selectAll));
    await click(button(t.extend));
    const dialog = document.querySelector("dialog")!;
    expect(button(t.send.extend, dialog)?.disabled).toBe(true);
    await fill(field(t.dueLabel), "20. 12. 2026. 23:59");
    expect(button(t.send.extend, dialog)?.disabled).toBe(true);
    await fill(field(t.reasonLabel), "technical");
    expect(button(t.send.extend, dialog)?.disabled).toBe(false);
    await click(button(t.send.extend, dialog));
    expect(send.mock.calls[0]![0]).toMatchObject({ op: "extend", dueAt: "2026-12-20T22:59:00.000Z", reasonId: "technical", ids: [B, A] });
    const lines = [...document.querySelectorAll("[data-testid=skupno-result] li")].map((li) => li.textContent);
    expect(lines).toEqual([`Ana Kovač: ${t.skippedLine("not_later")}`, `Šime Novak: ${t.doneLine("extend")}`]);
  });

  it("returns for revision only with a comment and a revision deadline", async () => {
    const { port, send } = skupno(done);
    await mountSubmissions(port);
    await click(box(t.selectOne("Šime Novak")));
    await click(button(t.return));
    const dialog = document.querySelector("dialog")!;
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    expect(button(t.send.return, dialog)?.disabled).toBe(true);
    await fill(field(t.revisionDueLabel), "22. 12. 2026. 12:00");
    await click(button(t.send.return, dialog));
    expect(send.mock.calls[0]![0]).toMatchObject({ op: "return", comment: "Dopunite zaključak.", revisionDueAt: "2026-12-22T11:00:00.000Z", ids: ["doc-a"], expectedSubmissionIds: [RECEIPT_A] });
  });

  it("pairs the alphabetical documents with their own receipts and retains the draft on a stale return", async () => {
    const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
    await mountSubmissions(port);
    await click(box(t.selectAll));
    await click(button(t.return));
    const dialog = document.querySelector("dialog")!;
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2026. 12:00");
    await click(button(t.send.return, dialog));
    expect(send.mock.calls[0]![0]).toMatchObject({ op: "return", ids: ["doc-b", "doc-a"], expectedSubmissionIds: [RECEIPT_B, RECEIPT_A] });
    expect(dialog.textContent).toContain(t.conflict);
    expect(dialog.querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    expect((field(t.revisionDueLabel) as HTMLInputElement).value).toContain("2026");
    expect(button(t.send.return, dialog)?.disabled).toBe(true);
    await click(button(t.send.return, dialog));
    expect(send).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(2));
  });

  it("retries an unavailable snapshot only on request, leaving the selection and other actions intact", async () => {
    const { port, send } = skupno(done);
    const targets = vi.fn(port.targets!).mockResolvedValueOnce(null);
    await mountSubmissions({ ...port, targets });
    await click(box(t.selectAll));
    expect(button(t.return)?.disabled).toBe(true);
    // A publication names the submissions too, so it waits for them; the extension names none and stays open.
    expect(button(t.publish)?.disabled).toBe(true);
    expect(button(t.extend)?.disabled).toBe(false);
    expect(targets).toHaveBeenCalledTimes(1);
    await click(button(t.retryTargets));
    expect(targets).toHaveBeenCalledTimes(2);
    expect(button(t.retryTargets)).toBeUndefined();
    expect(button(t.return)?.disabled).toBe(false);
    expect(box(t.selectAll)?.checked).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("keeps a conflicted draft only for its recipients and binds fresh identities on explicit reopen", async () => {
    const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
    const replacement = "00000000-0000-4000-8000-000000000033";
    const targets = vi.fn(port.targets!);
    await mountSubmissions({ ...port, targets });
    await click(box(t.selectOne("Šime Novak")));
    await click(button(t.return));
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2030. 12:00");
    const dialog = () => document.querySelector("dialog")!;
    await click(button(t.send.return, dialog()));
    // The second read only tells whether a new submission arrived; nothing is sent again.
    expect(targets).toHaveBeenCalledTimes(2);
    expect(dialog().textContent).toContain(t.conflict);
    expect(send).toHaveBeenCalledTimes(1);
    expect(button(t.send.return, dialog())?.disabled).toBe(true);
    targets.mockResolvedValueOnce(new Map([["doc-a", { documentId: "doc-a", revision: 1, submissionId: replacement }]]));
    await click(button(t.cancel, dialog()));
    expect(targets).toHaveBeenCalledTimes(3);
    await click(button(t.return));
    expect(send).toHaveBeenCalledTimes(1);
    expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    await click(button(t.send.return, dialog()));
    expect(send.mock.calls[1]![0]).toMatchObject({ expectedSubmissionIds: [replacement], revisionDueAt: "2030-12-22T11:00:00.000Z" });
    expect(send.mock.calls[1]![0].requestKey).not.toBe(send.mock.calls[0]![0].requestKey);
    await click(button(t.cancel, dialog()));
    await click(box(t.selectAll));
    await click(button(t.return));
    expect(dialog().querySelector("textarea")?.value).toBe("");
  });

  it("after a 409 names whose submission is new, links to the work and sends nothing again", async () => {
    const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
    const targets = vi.fn(port.targets!);
    await mountSubmissions({ ...port, targets }, undefined, (id) => `/rad/${id}`);
    await click(box(t.selectAll));
    await click(button(t.return));
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2030. 12:00");
    const dialog = () => document.querySelector("dialog")!;
    targets.mockResolvedValueOnce(new Map([
      ["doc-a", { documentId: "doc-a", revision: 2, submissionId: "00000000-0000-4000-8000-000000000033" }],
      ["doc-b", { documentId: "doc-b", revision: 1, submissionId: RECEIPT_B }],
    ]));
    await click(button(t.send.return, dialog()));
    expect(dialog().textContent).toContain(t.newSubmission("return"));
    const links = [...dialog().querySelectorAll<HTMLAnchorElement>("[data-testid=skupno-newer] a")];
    expect(links.map((a) => a.textContent)).toEqual([t.openWork("Šime Novak")]);
    expect(links[0]!.getAttribute("href")).toBe("/rad/doc-a");
    expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    expect(button(t.send.return, dialog())?.disabled).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([["a new submission", true], ["no newer submission found", false]])(
    "after a lost answer a 409 never says that nothing was sent: %s", async (_name, found) => {
      const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
      send.mockImplementationOnce(async () => ({ kind: "nepoznato" }));
      const targets = vi.fn(port.targets!);
      await mountSubmissions({ ...port, targets }, undefined, (id) => `/rad/${id}`);
      await click(box(t.selectAll));
      await click(button(t.return));
      await fill(field(t.commentLabel), "Dopunite zaključak.");
      await fill(field(t.revisionDueLabel), "22. 12. 2030. 12:00");
      const dialog = () => document.querySelector("dialog")!;
      await click(button(t.send.return, dialog()));
      expect(send).toHaveBeenCalledTimes(1);
      if (found) targets.mockResolvedValueOnce(new Map([
        ["doc-a", { documentId: "doc-a", revision: 2, submissionId: "00000000-0000-4000-8000-000000000033" }],
        ["doc-b", { documentId: "doc-b", revision: 1, submissionId: RECEIPT_B }],
      ]));
      else targets.mockRejectedValueOnce(new Error("offline"));
      await click(button(t.send.return, dialog()));
      expect(send).toHaveBeenCalledTimes(2);
      expect(dialog().textContent).toContain(found ? t.newSubmissionUnsure("return") : t.conflictUnsure);
      expect(dialog().textContent).not.toContain(t.newSubmission("return"));
      expect(dialog().textContent).not.toContain(t.conflict);
      expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
      expect(button(t.send.return, dialog())?.disabled).toBe(true);
    });

  it("keeps the general conflict text when the second read fails", async () => {
    const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
    const targets = vi.fn(port.targets!);
    await mountSubmissions({ ...port, targets });
    await click(box(t.selectAll));
    await click(button(t.return));
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2030. 12:00");
    const dialog = () => document.querySelector("dialog")!;
    targets.mockRejectedValueOnce(new Error("offline"));
    await click(button(t.send.return, dialog()));
    expect(dialog().textContent).toContain(t.conflict);
    expect(dialog().querySelector("[data-testid=skupno-newer]")).toBeNull();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("locks inputs while sending and keeps a conflicted draft through a real revision change and a failed refresh", async () => {
    const { port, send } = skupno(done);
    let resolve!: (outcome: SkupnoOutcome) => void;
    send.mockImplementationOnce(() => new Promise<SkupnoOutcome>(finish => { resolve = finish; }));
    const replacement = "00000000-0000-4000-8000-000000000033";
    const targets = vi.fn(port.targets!);
    const list = vi.fn(async (): Promise<SubmissionsRead> => ROWS);
    await mountSubmissions({ ...port, targets }, list);
    await click(box(t.selectOne("Šime Novak")));
    await click(button(t.return));
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2030. 12:00");
    const dialog = () => document.querySelector("dialog")!;
    await click(button(t.send.return, dialog()));
    expect(dialog().querySelector("textarea")?.disabled).toBe(true);
    expect((field(t.revisionDueLabel) as HTMLInputElement).disabled).toBe(true);
    await act(async () => resolve({ kind: "greska", code: "conflict" }));
    expect(dialog().querySelector("textarea")?.disabled).toBe(false);
    targets.mockResolvedValue(new Map([["doc-a", { documentId: "doc-a", revision: 2, submissionId: replacement }]]));
    await click(button(t.cancel, dialog()));
    expect(button(t.return)?.disabled).toBe(true);
    list.mockRejectedValueOnce(new Error("offline"));
    await click(button(t.refreshList));
    expect(button(t.return)?.disabled).toBe(true);
    if (ROWS.kind !== "ready") throw new Error("Missing test rows");
    list.mockResolvedValueOnce({ kind: "ready", rows: [{ ...ROWS.rows[0]!, revision: 2 }] });
    expect(button(t.publish)?.disabled).toBe(true);
    expect(button(t.extend)?.disabled).toBe(true);
    await click(button(submissionsMessages.retry));
    expect(box(t.selectOne("Šime Novak"))?.checked).toBe(true);
    await click(button(t.return));
    expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    expect(send).toHaveBeenCalledTimes(1);
    await click(button(t.send.return, dialog()));
    expect(send.mock.calls[1]![0]).toMatchObject({ expectedSubmissionIds: [replacement], revisionDueAt: "2030-12-22T11:00:00.000Z" });
    expect(send.mock.calls[1]![0].requestKey).not.toBe(send.mock.calls[0]![0].requestKey);
  });

  it("does not offer stale publication or cards while refreshing, then clears the list on lost access", async () => {
    const { port } = skupno(done);
    port.targets = async () => new Map([["doc-a", { documentId: "doc-a", revision: 2, submissionId: RECEIPT_A }]]);
    let respond!: (result: SubmissionsRead) => void;
    const list = vi.fn(async (): Promise<SubmissionsRead> => ROWS);
    const read: TeacherSubmissionsPort = { list, open: async () => ({ kind: "nepoznato" }) };
    const publish = vi.fn(async () => ({ kind: "nepoznato" as const }));
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root!.render(h(HostContext.Provider, { value: HOST }, h(TeacherSubmissions,
      { port: read, assignmentId: ASSIGNMENT, names: NAMES, skupno: port, objava: { publish, targets: port.targets! } }))));
    await click(box(t.selectOne("Šime Novak")));
    expect(button(objavaMessages.publish)?.disabled).toBe(false);
    list.mockReturnValueOnce(new Promise<SubmissionsRead>(resolve => { respond = resolve; }));
    await click(button(t.refreshList));
    expect(button(objavaMessages.publish)).toBeUndefined();
    expect(document.querySelector("[data-submission-row]")).toBeNull();
    expect(button(t.publish)?.disabled).toBe(true);
    await act(async () => respond({ kind: "greska", code: "not_found" }));
    expect(document.body.textContent).not.toContain("Šime Novak");
    expect(document.querySelector("[data-testid=skupno-bar]")).toBeNull();
    expect(button(objavaMessages.publish)).toBeUndefined();
    expect(publish).not.toHaveBeenCalled();
  });

  async function draftBeforeNames(port: SkupnoPort) {
    const read: TeacherSubmissionsPort = { list: async () => ROWS, open: async () => ({ kind: "nepoznato" }) };
    root = createRoot(document.body.appendChild(document.createElement("div")));
    const render = (names: Record<string, string>, current = port) => act(async () => root!.render(h(HostContext.Provider,
      { value: HOST }, h(TeacherSubmissions, { port: read, assignmentId: ASSIGNMENT, names, skupno: current }))));
    await render({});
    await click(box(t.selectAll));
    await click(button(t.return));
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2030. 12:00");
    return { render, dialog: () => document.querySelector("dialog")! };
  }

  it("preserves an unsent draft when names arrive in a different order and requires explicit confirmation", async () => {
    const { port, send } = skupno(done);
    const { render, dialog } = await draftBeforeNames(port);
    await render(NAMES);
    expect(button(t.send.return, dialog())?.disabled).toBe(true);
    await click(button(t.send.return, dialog()));
    await click(button(t.cancel, dialog()));
    await click(button(t.return));
    expect(send).not.toHaveBeenCalled();
    expect([...dialog().querySelectorAll("[data-testid=skupno-names] li")].map(li => li.textContent)).toEqual(["Ana Kovač", "Šime Novak"]);
    expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    expect((field(t.revisionDueLabel) as HTMLInputElement).value).toContain("2030");
    await click(button(t.send.return, dialog()));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({ ids: ["doc-b", "doc-a"], expectedSubmissionIds: [RECEIPT_B, RECEIPT_A],
      comment: "Dopunite zaključak.", revisionDueAt: "2030-12-22T11:00:00.000Z" });
  });

  it.each(["ordinary cancel", "changed receipt", "changed selection"])("does not restore the unsent draft on %s", async change => {
    const { port, send } = skupno(done);
    const { render, dialog } = await draftBeforeNames(port);
    if (change !== "ordinary cancel") await render(NAMES);
    await click(button(t.cancel, dialog()));
    if (change === "ordinary cancel") await render(NAMES);
    if (change === "changed selection") await click(box(t.selectOne("Ana Kovač")));
    if (change === "changed receipt") {
      await render(NAMES, { ...port, targets: async () => new Map([
        ["doc-a", { documentId: "doc-a", revision: 1, submissionId: RECEIPT_A }],
        ["doc-b", { documentId: "doc-b", revision: 1, submissionId: "00000000-0000-4000-8000-000000000033" }],
      ]) });
    }
    await click(button(t.return));
    expect(dialog().querySelector("textarea")?.value).toBe("");
    expect((field(t.revisionDueLabel) as HTMLInputElement).value).toBe("");
    expect(send).not.toHaveBeenCalled();
  });

  it("a return without a known outcome comes back only for the submissions it was sent for", async () => {
    const { port, send } = answers({ kind: "nepoznato" }, { kind: "greska", code: "conflict" });
    const { render, dialog } = await draftBeforeNames(port);
    await sendIt("return");
    await cancel();
    await click(button(t.return));
    expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    await sendIt("return");
    // The first attempt is still unknown, so the refusal may not say that nothing was sent.
    expect(dialog().textContent).toContain(t.conflictUnsure);
    expect(send.mock.calls[1]![0]).toEqual(send.mock.calls[0]![0]);
    await cancel();
    send.mockImplementationOnce(async () => ({ kind: "nepoznato" }));
    await click(button(t.return));
    await sendIt("return");
    await cancel();
    await render({}, { ...port, targets: async () => new Map([
      ["doc-a", { documentId: "doc-a", revision: 1, submissionId: RECEIPT_A }],
      ["doc-b", { documentId: "doc-b", revision: 1, submissionId: "00000000-0000-4000-8000-000000000033" }],
    ]) });
    await click(button(t.return));
    expect(dialog().querySelector("textarea")?.value).toBe("");
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("rebinds the same recipients in their new name order only on explicit reopen", async () => {
    const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
    const { render, dialog } = await draftBeforeNames(port);
    await click(button(t.send.return, dialog()));
    expect(send.mock.calls[0]![0]).toMatchObject({ ids: ["doc-a", "doc-b"], expectedSubmissionIds: [RECEIPT_A, RECEIPT_B] });
    await render(NAMES);
    expect(button(t.send.return, dialog())?.disabled).toBe(true);
    await click(button(t.cancel, dialog()));
    await click(button(t.return));
    expect(dialog().querySelector("textarea")?.value).toBe("Dopunite zaključak.");
    await click(button(t.send.return, dialog()));
    expect(send.mock.calls[1]![0]).toMatchObject({ ids: ["doc-b", "doc-a"], expectedSubmissionIds: [RECEIPT_B, RECEIPT_A] });
  });

  it("blocks returns and publication, not the deadline, when the snapshot has a newer revision", async () => {
    const { port, send } = skupno(done);
    port.targets = async () => new Map([["doc-a", { documentId: "doc-a", revision: 2, submissionId: RECEIPT_A }]]);
    await mountSubmissions(port);
    await click(box(t.selectOne("Šime Novak")));
    expect(button(t.return)?.disabled).toBe(true);
    expect(button(t.publish)?.disabled).toBe(true);
    expect(button(t.extend)?.disabled).toBe(false);
    expect(document.body.textContent).toContain(t.unconfirmed);
    expect(send).not.toHaveBeenCalled();
  });

  it("a refused publication keeps the selection, says what was not published and names whose submission is new", async () => {
    const { port, send } = answers({ kind: "greska", code: "conflict" }, { kind: "greska", code: "conflict" });
    const targets = vi.fn(port.targets!);
    await mountSubmissions({ ...port, targets });
    const dialog = () => document.querySelector("dialog")!;
    await click(box(t.selectAll));
    await click(button(t.publish));
    targets.mockResolvedValueOnce(new Map([
      ["doc-a", { documentId: "doc-a", revision: 2, submissionId: "00000000-0000-4000-8000-000000000032" }],
      ["doc-b", { documentId: "doc-b", revision: 1, submissionId: RECEIPT_B }],
    ]));
    await sendIt("publish");
    expect(send.mock.calls[0]![0]).toMatchObject({ op: "publish", ids: ["doc-b", "doc-a"], expectedSubmissionIds: [RECEIPT_B, RECEIPT_A] });
    expect(dialog().textContent).toContain(t.newSubmission("publish"));
    expect(dialog().textContent).toContain("Šime Novak");
    expect(button(t.send.publish, dialog())?.disabled).toBe(true);
    await cancel();
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(2));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not send a student whose work the server names no id for, and says nothing to send", async () => {
    const { port, send } = skupno(done);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const rows: SubmissionsRead = { kind: "ready", rows: [{ studentId: A, documentId: null, revision: 1, late: false, requestedMinute: null }] };
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(TeacherSubmissions, { port: { list: async () => rows, open: async (): Promise<VersionRead> => ({ kind: "nepoznato" }) }, assignmentId: ASSIGNMENT, names: NAMES, skupno: port }))); });
    await click(box(t.selectOne("Šime Novak")));
    await click(button(t.publish));
    expect(document.querySelector("dialog")?.textContent).toContain(t.nothingToSend);
    expect(button(t.send.publish, document.querySelector("dialog")!)?.disabled).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("Escape and Odustani close the dialog without sending", async () => {
    const { port, send } = skupno(done);
    await mountSubmissions(port);
    await click(box(t.selectOne("Ana Kovač")));
    await click(button(t.publish));
    await click(button(t.cancel, document.querySelector("dialog")!));
    expect(send).not.toHaveBeenCalled();
    expect(document.querySelector("[data-testid=skupno-count]")?.textContent).toBe(t.selected(1));
  });

  it("on the roster only explicitly unsubmitted works are paired with a null submission", async () => {
    const work = { assignmentId: ASSIGNMENT, title: "Esej", workType: "essay" };
    const students = [
      { studentId: A, name: "Šime Novak", group: null, works: [{ ...work, status: "submitted" as const, version: 3, documentId: "doc-a" }] },
      { studentId: B, name: "Ana Kovač", group: null, works: [{ ...work, status: "writing" as const, documentId: "doc-b" }] },
    ];
    const { port, send } = skupno(() => ({ kind: "greska", code: "conflict" }));
    port.targets = async () => new Map([
      ["doc-a", { documentId: "doc-a", submissionId: RECEIPT_A, revision: 3 }],
      ["doc-b", { documentId: "doc-b", submissionId: null, revision: null }],
    ]);
    root = createRoot(document.body.appendChild(document.createElement("div")));
    await act(async () => root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, {
      courseId: "c1", skupno: port, port: { read: async () => ({ kind: "ready" as const, data: { students } }) },
    }))));
    await fill(field(t.assignmentLabel), ASSIGNMENT);
    await click(box(t.selectAll));
    await click(button(t.return));
    await fill(field(t.commentLabel), "Dopunite zaključak.");
    await fill(field(t.revisionDueLabel), "22. 12. 2026. 12:00");
    await click(button(t.send.return, document.querySelector("dialog")!));
    expect(send.mock.calls[0]![0]).toMatchObject({ ids: ["doc-b", "doc-a"], expectedSubmissionIds: [null, RECEIPT_A] });
  });

  it("on the course list the action is for the chosen assignment; a student without it is not sent", async () => {
    const students = [
      { studentId: A, name: "Šime Novak", group: null, works: [{ assignmentId: "as-1", title: "Esej", workType: "essay", status: "submitted" as const, version: 1, documentId: "doc-a" }] },
      { studentId: B, name: "Ana Kovač", group: null, works: [] },
    ];
    const { port, send } = skupno(done);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(CourseStudents, {
        courseId: "c1", skupno: port, port: { read: async () => ({ kind: "ready" as const, data: { courseName: "Ogledni kolegij", students } }) },
      })));
    });
    await click(box(t.selectAll));
    // No assignment chosen: the actions stay off.
    expect(button(t.publish)?.disabled).toBe(true);
    await fill(field(t.assignmentLabel), "as-1");
    expect(button(t.publish)?.disabled).toBe(false);
    await click(button(t.publish));
    expect(document.querySelector("dialog")?.textContent).toContain(t.notApplicable(1));
    await click(button(t.send.publish, document.querySelector("dialog")!));
    expect(send.mock.calls[0]![0]).toMatchObject({ op: "publish", assignmentId: "as-1", ids: ["doc-a"], expectedSubmissionIds: [RECEIPT_A] });
  });
});
