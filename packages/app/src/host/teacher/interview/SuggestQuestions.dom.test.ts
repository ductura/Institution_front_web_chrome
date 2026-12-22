// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { LOCALE_KEY } from "../../../i18n/interface-locale";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { interviewSuggestEn } from "../../../i18n/messages.en";
import { FAKE_PREPARATION, FAKE_SUGGESTIONS, fakeTeacherPort } from "./fake-port";
import InterviewPage from "./InterviewPage";
import { interviewSuggestHr as m } from "./suggest-messages";
import type { InterviewOutcome, InterviewSuggestions } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const ID = "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a60";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
});

describe("PROC-RAZGOVOR-WEB suggested questions", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (port: ReturnType<typeof fakeTeacherPort>) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(InterviewPage, { port, documentId: ID, workHref: "/w", summaryHref: "/w/s" }));
    });
    return host;
  };
  const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label);
  const click = async (el: Element | undefined) => { await act(async () => { el?.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
  const type = async (el: HTMLTextAreaElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("shows nothing until asked, then the suggestions marked as the Assistant's and unreliable", async () => {
    const port = fakeTeacherPort();
    const host = await mount(port);
    expect(port.calls).not.toContain("suggest");
    expect(host.textContent).not.toContain(m.tag);
    await click(button(host, m.suggest));
    expect(port.calls).toContain("suggest");
    expect(host.textContent).toContain(m.tag);
    expect(host.textContent).toContain(m.unreliable);
    expect(host.textContent).toContain(m.revision(FAKE_SUGGESTIONS.revision));
    expect(host.textContent).toContain(FAKE_SUGGESTIONS.questions[0]);
    expect(host.querySelectorAll("section ol li textarea")).toHaveLength(2);
    // nothing was stored by asking
    expect(port.calls.filter((c) => c.startsWith("add:"))).toHaveLength(0);
  });

  it("saves an edited suggestion as a general question and takes it off the list", async () => {
    const port = fakeTeacherPort();
    const host = await mount(port);
    await click(button(host, m.suggest));
    const first = host.querySelector<HTMLTextAreaElement>("section ol li textarea")!;
    await type(first, "Uređeno pitanje?");
    await click(button(host, m.save));
    expect(port.calls).toContain("add:Uređeno pitanje?");
    expect(host.textContent).toContain(m.saved);
    expect(host.querySelectorAll("section ol li")).toHaveLength(1);
    expect(host.textContent).toContain("Uređeno pitanje?"); // now in the table of kept questions
  });

  it("does not save an empty draft and discards one without calling the server", async () => {
    const port = fakeTeacherPort();
    const host = await mount(port);
    await click(button(host, m.suggest));
    await type(host.querySelector<HTMLTextAreaElement>("section ol li textarea")!, "   ");
    await click(button(host, m.save));
    expect(host.textContent).toContain(m.empty);
    expect(port.calls.filter((c) => c.startsWith("add:"))).toHaveLength(0);
    await click(button(host, m.discard));
    expect(host.querySelectorAll("section ol li")).toHaveLength(1);
    expect(port.calls.filter((c) => c.startsWith("add:") || c.startsWith("remove:"))).toHaveLength(0);
  });

  it.each([["unavailable", m.saveUnconfirmed], ["rejected", m.saveFailed]] as const)("keeps the draft when the save ends %s", async (kind, message) => {
    const port = fakeTeacherPort();
    port.addQuestion = async () => ({ kind });
    const host = await mount(port);
    await click(button(host, m.suggest));
    await click(button(host, m.save));
    expect(host.textContent).toContain(message);
    expect(host.textContent).not.toContain(m.saved);
    expect(host.querySelectorAll("section ol li")).toHaveLength(2);
  });

  it.each<[string, InterviewOutcome<InterviewSuggestions>, string | null]>([
    ["409 (not submitted or limit)", { kind: "conflict" }, m.conflict],
    ["404", { kind: "notFound" }, m.notFound],
    ["503", { kind: "unavailable" }, m.failed],
    ["401", { kind: "signedOut" }, null],
  ])("answers %s with a closed text and no list", async (_n, outcome, expected) => {
    const host = await mount(fakeTeacherPort(FAKE_PREPARATION, outcome));
    await click(button(host, m.suggest));
    expect(host.querySelectorAll("section ol li")).toHaveLength(0);
    if (expected !== null) expect(host.textContent).toContain(expected);
    expect(host.textContent).not.toContain(m.tag);
  });

  it("says when the work was long and the suggestion used its beginning", async () => {
    const host = await mount(fakeTeacherPort(FAKE_PREPARATION, { kind: "ok", value: { ...FAKE_SUGGESTIONS, truncated: true } }));
    await click(button(host, m.suggest));
    expect(host.textContent).toContain(m.truncated);
  });

  it("is in English inside the English locale and shows no Croatian suggestion text", async () => {
    window.localStorage.setItem(LOCALE_KEY, "en");
    try {
      const port = fakeTeacherPort();
      const host = document.createElement("div");
      document.body.append(host);
      root = createRoot(host);
      await act(async () => {
        root?.render(h(LocaleProvider, { call: (async () => ({ ok: false, status: 404 })) as never, children: h(InterviewPage, { port, documentId: ID, workHref: "/w", summaryHref: "/w/s" }) }));
      });
      await click(button(host, interviewSuggestEn.suggest));
      expect(host.textContent).toContain(interviewSuggestEn.tag);
      expect(host.textContent).toContain(interviewSuggestEn.unreliable);
      expect(host.textContent).not.toContain(m.tag);
      expect(button(host, interviewSuggestEn.save)).toBeDefined();
    } finally {
      window.localStorage.removeItem(LOCALE_KEY);
    }
  });
});
