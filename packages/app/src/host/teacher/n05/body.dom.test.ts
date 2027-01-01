// @vitest-environment jsdom
// N-05 "Brz put": what the list and the chosen work show, and what the page says when there is nothing to show.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { goToSignIn } from "../../../../../../src/client/api.ts";
import { bySurname, fullName, type FastPathStudent } from "../../../../../../src/components/teacher/fast-path";
import { liveWorkHref, SUMMARY_ANCHOR } from "../../../../../../src/components/teacher/LiveWorkFrame";
import { DEMO_FAST_PATH } from "../../../../../../src/lib/i18n/demo-fast-path.hr";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";
import { hostText } from "../../../text";
import { HostContext, type HostValue } from "../../context";
import FastPathPage, { FastPathBody } from "./FastPathPage";
import { fastPathHostText as t } from "./messages.hr";
import type { FastPathAnswer } from "./model";

const query = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query.value),
}));
vi.mock("../../../../../../src/client/api.ts", async (original) => ({ ...(await original<object>()), goToSignIn: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fp = messagesHr.fastPath;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/brz-put" }, role: "teacher" } as unknown as HostValue;
const started = DEMO_FAST_PATH.find((s) => s.record !== null)!;
const pending = DEMO_FAST_PATH.find((s) => s.record === null)!;

let root: Root;
let host: HTMLDivElement;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

async function show(element: ReactElement): Promise<void> {
  await act(async () => root.render(element));
}
const body = (students: readonly FastPathStudent[]) => show(h(FastPathBody, { students, hrefOf: (path) => `/demo${path}` }));
const names = () => [...host.querySelectorAll("nav a strong")].map((name) => name.textContent);
const step = (label: string) => host.querySelector(`button[aria-label="${label}"]`)!;
const hrefs = () => [...host.querySelectorAll("a")].map((link) => link.getAttribute("href"));

describe("FastPathBody", () => {
  it("lists by surname whatever the order of the answer, chooses the first and links to its work and summary", async () => {
    const sorted = bySurname(DEMO_FAST_PATH);
    const work = liveWorkHref(sorted[0]!.documentId);
    expect(work).not.toBeNull();
    for (const students of [DEMO_FAST_PATH, [...DEMO_FAST_PATH].reverse()]) {
      // A new mount, so the choice starts anew.
      act(() => root.unmount());
      root = createRoot(host);
      await body(students);
      expect(names()).toEqual(sorted.map(fullName));
      const chosen = host.querySelectorAll('[aria-current="true"]');
      expect(chosen).toHaveLength(1);
      expect(chosen[0]!.textContent).toContain(fullName(sorted[0]!));
      expect(step(t.previous).getAttribute("aria-disabled")).toBe("true");
      expect(step(t.next).getAttribute("aria-disabled")).toBeNull();
      expect(hrefs()).toContain(`/demo${work}`);
      const tabs = [...host.querySelectorAll<HTMLElement>('[role="tablist"] [role="tab"]')];
      expect(tabs.map((tab) => tab.textContent)).toEqual([fp.views.text, fp.views.summary]);
      await act(async () => tabs[1]!.click());
      expect(hrefs()).toContain(`/demo${work}#${SUMMARY_ANCHOR}`);
    }
  });

  it("shows a student without a name last, in words, never as an id", async () => {
    await body([{ ...pending, id: "s-77", givenName: null, surname: null }, ...DEMO_FAST_PATH]);
    expect(names().at(-1)).toBe(fp.unnamed);
    expect(host.innerHTML).not.toContain("s-77");
  });

  it("says in words whether there are pastes, with nothing to click and nothing marked in the text", async () => {
    const withPaste = DEMO_FAST_PATH.find((s) => s.record && s.record.pastesWithoutSource > 0)!;
    await body([withPaste]);
    const line = host.querySelector('[data-line="pastes"]')!;
    expect(line.textContent).toBe(t.pastesSome);
    expect(line.querySelector("button, a")).toBeNull();
    expect(host.querySelector("[data-marked]")).toBeNull();
  });

  it("a work that has not started has no details, no views and no link to the work", async () => {
    await body([pending]);
    expect(host.textContent).toContain(t.notStarted);
    expect(host.querySelector('details, [role="tablist"], [data-line]')).toBeNull();
    expect(host.textContent).not.toContain(fp.openWork);
    expect(step(t.next).getAttribute("aria-disabled")).toBe("true");
  });

  it("offers no control that sorts, filters or writes", async () => {
    await body(DEMO_FAST_PATH);
    expect(host.querySelector("select, textarea, input, form")).toBeNull();
  });

  it("says each state in words and does not order by it", async () => {
    const works = ["submitted", "notice_pending", "writing"] as const;
    await body(works.map((work, i) => ({ ...pending, id: `s${i}`, givenName: "Ana", surname: `Prezime${i}`, work })));
    const states = [...host.querySelectorAll<HTMLElement>("nav [data-work]")];
    expect(states.map((state) => [state.dataset.work, state.textContent])).toEqual(works.map((work) => [work, t.work[work]]));
    expect(names()).toEqual(["Ana Prezime0", "Ana Prezime1", "Ana Prezime2"]);
  });

  it("draws every block in order: items as list entries, quotes as a block quote", async () => {
    const blocks = [
      { kind: "heading", text: "Uvod" },
      { kind: "bulletItem", text: "prva stavka" },
      { kind: "bulletItem", text: "druga stavka" },
      { kind: "paragraph", text: "Odlomak između." },
      { kind: "quote", text: "prvi red navoda" },
      { kind: "quote", text: "drugi red navoda" },
      { kind: "bulletItem", text: "nova lista" },
    ] as const;
    await body([{ ...started, record: { ...started.record!, blocks } }]);
    const drawn = [...host.querySelectorAll("article > *")].map((el) => el.outerHTML);
    expect(drawn).toEqual([
      "<h3>Uvod</h3>",
      "<ul><li>prva stavka</li><li>druga stavka</li></ul>",
      "<p>Odlomak između.</p>",
      "<blockquote><p>prvi red navoda</p><p>drugi red navoda</p></blockquote>",
      "<ul><li>nova lista</li></ul>",
    ]);
  });
});

describe("FastPathPage without works to show", () => {
  const page = (read: () => Promise<FastPathAnswer>) => h(HostContext.Provider, { value: HOST }, h(FastPathPage, { read }));
  beforeEach(() => {
    query.value = "zadatak=a1";
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 503 })));
  });
  const noName = () => {
    expect(host.querySelector("nav")).toBeNull();
    for (const s of DEMO_FAST_PATH) if (s.surname) expect(host.textContent).not.toContain(s.surname);
  };

  it.each([
    ["no works", { kind: "ok", students: [] }, t.emptyText],
    ["a teacher of another course", { kind: "forbidden" }, messagesHr.teacher.signedOut],
    ["an expired sign-in", { kind: "signedOut" }, hostText.signingIn],
  ] as const)("says so for %s and shows no name", async (_name, answer, text) => {
    await show(page(async () => answer));
    expect(host.textContent).toContain(text);
    noName();
    expect(vi.mocked(goToSignIn).mock.calls.length).toBe(answer.kind === "signedOut" ? 1 : 0);
  });

  it("says that it is loading until the answer arrives", async () => {
    await show(page(() => new Promise(() => {})));
    expect(host.textContent).toContain(hostText.loading);
    noName();
  });

  it("offers a new read when the works are not available, and shows them when it succeeds", async () => {
    const read = vi.fn<() => Promise<FastPathAnswer>>()
      .mockResolvedValueOnce({ kind: "unavailable" })
      .mockResolvedValueOnce({ kind: "ok", students: [started] });
    await show(page(read));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(besideRetry(t.unavailable));
    noName();
    const retry = [...host.querySelectorAll("button")].find((button) => button.textContent === t.retry)!;
    await act(async () => retry.click());
    expect(names()).toEqual([fullName(started)]);
  });

  it("asks for an assignment when none is named and none can be offered", async () => {
    query.value = "";
    const read = vi.fn<() => Promise<FastPathAnswer>>();
    await show(page(read));
    await vi.waitFor(() => expect(host.textContent).toContain(fp.pickAssignment));
    expect(read).not.toHaveBeenCalled();
    noName();
  });
});

describe("FastPathBody, a record that cannot be read", () => {
  it("says so for that student and offers no mark", async () => {
    await body([{ ...started, record: null, recordUnavailable: true }]);
    expect(host.textContent).toContain(messagesHr.summaryCard.unavailable);
    expect(host.textContent).not.toContain(t.notStarted);
    expect(host.querySelector("button[aria-pressed]")).toBeNull();
  });

  it("shows the text, says that the record is not readable, and names nothing of the record (R-203)", async () => {
    const { record, ...rest } = started;
    await body([{ ...rest, work: "writing", lastChangeAt: null, record: null, recordUnavailable: true, textOnly: record!.blocks }]);
    expect(host.querySelector('[role="status"]')?.textContent).toBe(t.recordUnreadable);
    expect(host.querySelector("[data-submitted-text]")?.textContent).toContain(record!.blocks[0]!.text);
    expect(host.querySelector("details")).toBeNull();
    expect(host.querySelector('[role="tab"]')).toBeNull();
    const mark = host.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    act(() => mark.click());
    expect(mark.getAttribute("aria-pressed")).toBe("true");
  });
});
