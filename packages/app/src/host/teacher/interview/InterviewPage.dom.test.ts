// @vitest-environment jsdom
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { FAKE_PREPARATION, fakeTeacherPort } from "./fake-port";
import InterviewPage from "./InterviewPage";
import { interviewMessages as text } from "./messages.hr";
import type { InterviewTeacherPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID = "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a60";

// jsdom has no modal <dialog>: the open attribute stands in for it.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});

describe("N-14 teacher interview page (WEB-DIZ-B-N14)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (port: InterviewTeacherPort, originHref?: string) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(InterviewPage, { port, documentId: ID, workHref: "/aplikacija/nastavnik/rad/x", summaryHref: "/aplikacija/nastavnik/rad/x/sazetak", originHref }));
    });
    return host;
  };
  const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
  const click = async (el: Element | undefined) => { await act(async () => { el?.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };

  it("keeps the recorded criterion in its row, without substituting a name for an unknown key", async () => {
    const question = FAKE_PREPARATION.questions[0]!;
    const links = [
      { rubricVersion: 0, criterionId: "method", title: "workingCriteria.method" },
      { rubricVersion: 7, criterionId: "private_id", title: "<i>Obrada podataka</i>" },
      { rubricVersion: 0, criterionId: "method", title: "workingCriteria.structure" },
      undefined,
    ];
    const host = await mount(fakeTeacherPort({ ...FAKE_PREPARATION, questions: links.map((criterion, i) => ({
      ...question, id: String(i), ...(criterion && { criterion }),
    })) }));
    const rows = [...host.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(4);
    expect(rows[0]!.textContent).toContain("Kriterij „Metoda i analiza” iz zadane rubrike");
    expect(rows[1]!.textContent).toContain("Kriterij „<i>Obrada podataka</i>” iz rubrike (verzija 7)");
    expect(rows[1]!.querySelector("i")).toBeNull();
    expect(rows[2]!.textContent).toContain("Naziv kriterija iz zadane rubrike nije dostupan.");
    expect(rows[3]!.textContent).not.toContain("Kriterij");
    expect(host.textContent).not.toMatch(/workingCriteria|private_id/u);
  });

  it.each([true, false])("shows the recorded closing in its own row without offering removal (system error %s)", async (systemError) => {
    const question = FAKE_PREPARATION.questions[0]!;
    const closing = { closedAt: "2026-12-29T10:00:00.000Z", systemError, reason: "Razlog uz prvo pitanje." };
    const port = fakeTeacherPort({ ...FAKE_PREPARATION, invitedAt: "2026-11-25T10:00:00.000Z", questions: [
      { ...question, closing },
      { ...question, id: ID, questionText: "Drugo pitanje?" },
      { ...question, id: "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a62", mine: false, questionText: "Tuđe pitanje?" },
    ] });
    const host = await mount(port);
    const [closed, open, other] = host.querySelectorAll("tbody tr");
    expect(closed?.querySelector("td:last-child")?.getAttribute("data-label")).not.toBe(text.remove);
    expect(closed?.querySelector("button")).toBeNull();
    expect(closed?.textContent).toContain(question.questionText);
    expect(closed?.textContent).toContain("Pitanje zatvoreno");
    expect(closed?.textContent).toContain("29. prosinca 2026. u 11:00");
    expect(closed?.textContent).toContain(systemError ? "Uzrok je greška sustava." : "Uzrok nije greška sustava.");
    expect(closed?.textContent).toContain(closing.reason);
    expect(open?.textContent).not.toContain(closing.reason);
    expect(open?.querySelector("button")?.textContent).toBe(text.remove);
    // After the invitation any teacher of the work may close another teacher's question, but never remove it (OC-55).
    expect([...other!.querySelectorAll("button")].map((b) => b.textContent)).toEqual([text.close]);
    expect(port.calls).toEqual([]);
  });

  it("keeps long questions and closing reasons intact and lets them wrap in their cells", async () => {
    const question = { ...FAKE_PREPARATION.questions[0]!, questionText: "a".repeat(2000) };
    const closing = { closedAt: "2026-12-29T10:00:00.000Z", systemError: false, reason: "b".repeat(2000) };
    const port = fakeTeacherPort({
      ...FAKE_PREPARATION,
      invitedAt: "2026-11-25T10:00:00.000Z",
      questions: [{ ...question, closing }, { ...question, id: ID }],
      explanations: [{
        id: "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a63", questionId: question.id,
        text: "Odgovor na pitanje.", createdAt: "2026-11-26T10:00:00.000Z",
      }],
    });
    const host = await mount(port);
    const repeated = host.querySelector("li strong");
    expect(repeated?.textContent).toBe(question.questionText);
    expect(repeated?.closest("li")?.style.overflowWrap).toBe("anywhere");
    const cells = host.querySelectorAll<HTMLElement>("tbody td:nth-child(3)");
    expect(cells).toHaveLength(2);
    expect(cells[0]?.textContent).toContain(closing.reason);
    for (const cell of cells) {
      expect(cell.textContent).toContain(question.questionText);
      expect(cell.querySelector("div")?.style.overflowWrap).toBe("anywhere");
    }
  });

  it("EF-172: a question about a moment of the recording opens the replay there; one without offers nothing", async () => {
    const [first] = FAKE_PREPARATION.questions;
    const questions = [{ ...first!, atRevision: 12 }, { ...first!, id: "22222222-2222-4222-8222-222222222222" }];
    const host = await mount(fakeTeacherPort({ ...FAKE_PREPARATION, questions }));
    const links = [...host.querySelectorAll("a")].filter((a) => a.textContent === "Na snimci");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/aplikacija/nastavnik/rad/x/reprodukcija?iz=history&verzija=12"]);
  });

  it("asks before sending the invitation and sends only after the confirmation", async () => {
    const port = fakeTeacherPort();
    const host = await mount(port);
    expect(host.querySelector("dialog[open]")).toBeNull();
    await click(button(host, text.invite));
    const dialog = host.querySelector("dialog[open]");
    expect(dialog?.textContent).toContain(text.confirmTitle);
    expect(dialog?.textContent).toContain(text.confirmBody);
    expect(port.calls).not.toContain("invite");
    await click(button(host, text.cancel));
    expect(host.querySelector("dialog[open]")).toBeNull();
    expect(port.calls.filter((c) => c.startsWith("invite"))).toHaveLength(0);
    await click(button(host, text.invite));
    await click(button(host, text.confirmSend));
    expect(port.calls.some((c) => c.startsWith("invite"))).toBe(true);
    expect(host.textContent).toContain("Poziv je poslan");
  });

  it("names the paragraph, shows the origin link and the before-invitation sentence", async () => {
    const host = await mount(fakeTeacherPort(), "/aplikacija/nastavnik/rad/x#podrijetlo");
    expect(host.textContent).toContain("Odlomak 3");
    expect(host.textContent).toContain(text.studentSeesThemLater);
    expect(host.querySelector(`a[href="/aplikacija/nastavnik/rad/x#podrijetlo"]`)?.textContent).toBe(text.originLink);
    expect(host.textContent).toContain(text.dateLabel);
    expect(host.textContent).toContain(text.timeLabel);
    expect(host.textContent).not.toContain("(hh:mm)");
  });

  it("a load error is a role=alert frame with the retry link; 404 and 401 are not read errors", async () => {
    const fail = (kind: "unavailable" | "notFound" | "signedOut"): InterviewTeacherPort => ({ ...fakeTeacherPort(), read: async () => ({ kind }) });
    const unavailable = await mount(fail("unavailable"));
    expect(unavailable.querySelector('[role="alert"]')?.textContent).toContain(besideRetry(text.unavailable));
    expect(button(unavailable, text.retry)).toBeDefined();
    act(() => root?.unmount()); document.body.innerHTML = "";
    const missing = await mount(fail("notFound"));
    expect(missing.querySelector('[role="alert"]')).toBeNull();
    expect(missing.textContent).toContain("Stranica ne postoji");
    act(() => root?.unmount()); document.body.innerHTML = "";
    const out = await mount(fail("signedOut"));
    expect(out.querySelector('[role="alert"]')).toBeNull();
    expect(button(out, text.retry)).toBeUndefined();
  });
});
