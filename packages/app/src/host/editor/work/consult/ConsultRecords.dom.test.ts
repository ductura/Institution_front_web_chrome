// @vitest-environment jsdom
// Owner decision 4. 12. 2026. (replaces NF6-MK4): the student owner answers a consultation record
// once; teacher and collaborator only read the answer. Client calls are faked; all data is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ readConsultationList: vi.fn(), answerConsultationRecord: vi.fn() }));
vi.mock("../../../../../../../src/client/consultation-records", async (original) => ({
  ...(await original<typeof import("../../../../../../../src/client/consultation-records")>()),
  readConsultationList: client.readConsultationList,
  answerConsultationRecord: client.answerConsultationRecord,
}));

import { ConsultRecords } from "./ConsultRecords";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (confirmation: unknown = null) => ({ id: "11111111-1111-4111-8111-111111111111", heldOn: "2026-12-01", revision: 3, topic: "Tema", agreement: "Dogovor", additions: [], confirmation });
const ready = (...records: unknown[]) => ({ kind: "ready", records });
const ANSWER = { state: "confirmed", objection: null, answeredAt: "2026-12-02T10:00:00.000Z" };

describe("ConsultRecords answer", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  beforeEach(() => { client.readConsultationList.mockReset(); client.answerConsultationRecord.mockReset(); });
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (role: "student" | "teacher" | "collaborator") => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(ConsultRecords, { documentId: "izmisljeni-rad-0001", role, revision: 3 })); });
  };
  const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === text);
  const click = async (el: Element | undefined) => { await act(async () => { el?.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
  const type = async (el: HTMLTextAreaElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("offers enabled buttons to the student on an unanswered record, no placeholder text", async () => {
    client.readConsultationList.mockResolvedValue(ready(row()));
    await mount("student");
    expect(button("Potvrđujem")?.disabled).toBe(false);
    expect(button("Imam primjedbu")?.disabled).toBe(false);
    expect(host.textContent).not.toContain("trenutačno nisu dostupne");
  });

  it("confirms and then shows the answer instead of the buttons", async () => {
    client.readConsultationList.mockResolvedValue(ready(row()));
    client.answerConsultationRecord.mockResolvedValue({ kind: "answered", answer: ANSWER });
    await mount("student");
    await click(button("Potvrđujem"));
    expect(client.answerConsultationRecord).toHaveBeenCalledWith("izmisljeni-rad-0001", row().id, { state: "confirmed" });
    expect(button("Potvrđujem")).toBeUndefined();
    expect(host.textContent).toMatch(/Potvrdili ste zapis, .*[^.]\.(?!\.)/u);
  });

  it("asks for the objection text, requires it, then sends it", async () => {
    client.readConsultationList.mockResolvedValue(ready(row()));
    client.answerConsultationRecord.mockResolvedValue({ kind: "answered", answer: { state: "objected", objection: "Datum nije točan", answeredAt: ANSWER.answeredAt } });
    await mount("student");
    await click(button("Imam primjedbu"));
    await click(button("Pošalji primjedbu"));
    expect(client.answerConsultationRecord).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Upišite primjedbu");
    await type(host.querySelector("textarea[maxlength='2000']") as HTMLTextAreaElement, "  Datum nije točan ");
    await click(button("Pošalji primjedbu"));
    expect(client.answerConsultationRecord).toHaveBeenCalledWith("izmisljeni-rad-0001", row().id, { state: "objected", objection: "Datum nije točan" });
    expect(host.textContent).toContain("Imate primjedbu na zapis");
    expect(host.textContent).toContain("Datum nije točan");
    expect(button("Pošalji primjedbu")).toBeUndefined();
  });

  it("re-reads and shows the stored answer on 409", async () => {
    client.readConsultationList.mockResolvedValueOnce(ready(row())).mockResolvedValueOnce(ready(row(ANSWER)));
    client.answerConsultationRecord.mockResolvedValue({ kind: "already-answered" });
    await mount("student");
    await click(button("Potvrđujem"));
    expect(client.readConsultationList).toHaveBeenCalledTimes(2);
    expect(button("Potvrđujem")).toBeUndefined();
    expect(host.textContent).toMatch(/Potvrdili ste zapis, .*[^.]\.(?!\.)/u);
  });

  it("hides the buttons on 404 or 403", async () => {
    client.readConsultationList.mockResolvedValue(ready(row()));
    client.answerConsultationRecord.mockResolvedValue({ kind: "hidden" });
    await mount("student");
    await click(button("Potvrđujem"));
    expect(button("Potvrđujem")).toBeUndefined();
    expect(button("Imam primjedbu")).toBeUndefined();
  });

  it("shows a plain message and keeps the buttons on other errors", async () => {
    client.readConsultationList.mockResolvedValue(ready(row()));
    client.answerConsultationRecord.mockResolvedValue({ kind: "unavailable" });
    await mount("student");
    await click(button("Potvrđujem"));
    expect(host.querySelector("[role=alert]")?.textContent).toContain("trenutačno nije dostupan");
    expect(button("Potvrđujem")).toBeDefined();
  });

  it.each(["teacher", "collaborator"] as const)("shows the %s the student's answer and never the buttons", async (role) => {
    client.readConsultationList.mockResolvedValue(ready(row({ state: "objected", objection: "Datum nije točan", answeredAt: ANSWER.answeredAt })));
    await mount(role);
    expect(host.textContent).toContain("Student ima primjedbu na zapis");
    expect(host.textContent).toContain("Datum nije točan");
    expect(button("Potvrđujem")).toBeUndefined();
    expect(button("Imam primjedbu")).toBeUndefined();
  });

  it("shows the Zagreb day of the answer, not the UTC day (23:30 UTC on 3. 12. is already 4. 12.)", async () => {
    client.readConsultationList.mockResolvedValue(ready(row({ state: "confirmed", objection: null, answeredAt: "2026-12-03T23:30:00.000Z" })));
    await mount("teacher");
    expect(host.textContent).toContain("4. prosinca 2026.");
    expect(host.textContent).not.toContain("3. prosinca 2026.");
  });

  it("gives the teacher no buttons on an unanswered record", async () => {
    client.readConsultationList.mockResolvedValue(ready(row()));
    await mount("teacher");
    expect(button("Potvrđujem")).toBeUndefined();
  });
});
