// @vitest-environment jsdom
// WEB-NUZ-PG: "Pregled rada" as a teacher meets it, over stand-in reads. Invented work, student and course only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { summaryMeasures as measure } from "../../../shared/work-review/summary-measures.hr";
import { FAKE_COMPLETE, FAKE_DETAILS } from "../../n10/fake-port";
import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary";
import type { DeclarationPort } from "../../../../../../../src/client/declaration";
import { HostContext, type HostValue } from "../../../context";
import type { MatchCall } from "../../../shared/provenance/contract";
import type { MatchRead } from "../../../shared/provenance/match-model";
import type { ProvenanceCall } from "../../../shared/provenance/read";
import { n10Messages } from "../../n10/messages.hr";
import type { FacultyComparison } from "../../n10/model";
import type { Outcome } from "./model";
import type { HeaderRead, ReviewReads } from "./read";
import type { ReviewExtras } from "./extras";
import ReviewPage from "./ReviewPage";
import { reviewMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialog; the dialog only needs to be open.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const HOST = { base: "/aplikacija", page: { path: "/nastavnik/rad/[id]/pregled" }, role: "teacher" } as unknown as HostValue;
const DOCUMENT = "rad-izmisljeni-b";
const READY = { kind: "ready", header: {
  facts: { studentName: "Student A", assignmentId: "00000000-0000-4000-8000-0000000000a1", state: "predano", previousId: "rad-izmisljeni-a", nextId: null, receipt: {
        submittedAt: "2026-11-28T15:00:00.000Z", dueAt: "2026-11-30T22:59:00.000Z", afterDeadline: false, version: 7, record: "continuous",
      } },
  context: { course: "Kolegij A", title: "Lokalni mediji", workType: "essay", dueAt: "2026-11-30T22:59:00.000Z" },
  grade: "eligible",
} } satisfies HeaderRead;
const SUMMARY: ProcessSummaryV1 = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 2, items: [] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [], smallerCount: 0 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "complete",
} as const;
const ok = <T,>(value: T): Promise<Outcome<T>> => Promise.resolve({ kind: "ok", value });

function reads(over: Partial<ReviewReads> = {}): ReviewReads {
  return {
    header: async () => READY,
    summary: () => ok(SUMMARY as never),
    details: () => ok({ summary: SUMMARY, details: { activeEditingMinutes: 40, keyEvents: [] } }),
    thresholds: async () => ({ kind: "notFound" }),
    ...over,
  };
}

const QUIET: ReviewExtras = {
  composition: async () => ({ kind: "empty" }), disputes: async () => ({ kind: "ok", disputes: [] }),
  comments: async () => ({ kind: "ok", threads: [] }), drafts: async () => ({ kind: "ready", drafts: [] }), seen: async () => ({ kind: "ready", items: [] }),
};
const provenance: ProvenanceCall = async () => ({ kind: "noMarks" });
const DECLARATION: DeclarationPort = {
  readStudent: async () => ({ kind: "unavailable" }),
  confirm: async () => ({ kind: "unavailable" }),
  readTeacher: async () => ({
    kind: "ready", confirmedAt: "2026-11-20T10:00:00.000Z", assistantAllowed: true, uses: [], transfers: [], external: [],
    conversations: [{
      conversationId: "00000000-0000-4000-8000-0000000000c1", title: "Razgovor o strukturi", reason: "student_added",
      assistantName: "Ogledni Pružatelj, Model Z", throughSeq: 2,
      turns: [{ seq: 1, author: "student", text: "Ogledno pitanje." }, { seq: 2, author: "assistant", text: "Ogledni odgovor." }],
    }],
  }),
};

describe("WEB-NUZ-PG Pregled rada", () => {
  let root: Root | undefined;
  beforeEach(() => { window.history.replaceState(null, "", "/aplikacija/nastavnik/rad/rad-izmisljeni-b/pregled?kartica=sazetak"); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (given: ReviewReads, matchCall: MatchCall = async () => ({ kind: "none" })) => {
    const el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => {
      root!.render(h(HostContext.Provider, { value: HOST },
        h(ReviewPage, { documentId: DOCUMENT, reads: given, matchCall, extras: QUIET, provenanceCall: provenance, declarationPort: DECLARATION })));
    });
    await settle();
    return el;
  };

  it.each([
    ["nije_predano", null], ["nije_predano", READY.header.facts.receipt],
    ["ceka", null], ["predano", null], ["nakon_roka", null],
  ] as const)("holds back review tools for %s until the receipt is confirmed (%j)", async (state, receipt) => {
    window.history.replaceState(null, "", "/aplikacija/nastavnik/rad/rad-izmisljeni-b/pregled?kartica=izjava");
    let header: HeaderRead = { kind: "ready", header: { ...READY.header, facts: { ...READY.header.facts, state, receipt } } };
    let summaries = 0;
    const el = await mount(reads({ header: async () => header, summary: () => { summaries++; return ok(SUMMARY as never); } }));
    expect(el.querySelector("[data-review-print], [role=tab], [data-nf5]")).toBeNull();
    expect(summaries).toBe(0);
    expect(el.querySelector('a[href="/aplikacija/nastavnik/rad/rad-izmisljeni-b"]')).not.toBeNull();
    header = READY;
    await act(async () => { [...el.querySelectorAll("button")].find(b => b.textContent === t.retry)!.click(); });
    await settle();
    expect(el.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(t.tabDeclaration);
    expect(el.querySelector("[data-review-print]")).not.toBeNull();
  });

  it("opens a submitted work whose receipt is withheld, without the student's name", async () => {
    const withheld: HeaderRead = { kind: "ready", header: { ...READY.header, withheld: true, facts: { ...READY.header.facts, studentName: null, receipt: null } } };
    const el = await mount(reads({ header: async () => withheld }));
    expect(el.querySelector("[data-review-print]")).not.toBeNull();
    expect(el.textContent).not.toContain(t.awaitingReceipt);
    expect(el.textContent).not.toContain("Student A");
  });

  it("R-155: names the rules the submitted work is compared with, or says they are not known", async () => {
    const row = { origin: "pasted_unknown", state: "exceeded", measuredPercent: 12, thresholdPercent: 10 } as const;
    const rules = async (value: FacultyComparison) => {
      const el = await mount(reads({ thresholds: () => ok(value) }));
      const said = el.querySelector('[data-part="pg-rules"]')!.textContent;
      act(() => root?.unmount());
      return said;
    };
    expect(await rules({ rows: [row] })).not.toContain(n10Messages.rulesAtSubmission);
    expect(await rules({ rows: [row], rules: { basis: "submission", changedSince: false } })).toContain(n10Messages.rulesAtSubmission);
    const unknown = await rules({ rows: [], rules: { basis: "unknown" } });
    expect(unknown).toContain(n10Messages.rulesUnknown);
    expect(unknown).not.toContain(t.rulesNone);
    expect(await rules({ rows: [] })).toContain(t.rulesNone);
  });

  it("never starts the next work’s readers under the previous document's receipt", async () => {
    const requested: string[] = [];
    const given = reads({
      header: async id => id === DOCUMENT ? READY : { kind: "unavailable" },
      summary: id => { requested.push(id); return ok(SUMMARY as never); },
    });
    const el = await mount(given);
    expect(requested).toContain(DOCUMENT);
    await act(async () => {
      root!.render(h(HostContext.Provider, { value: HOST },
        h(ReviewPage, { documentId: "rad-izmisljeni-a", reads: given, extras: QUIET, provenanceCall: provenance, declarationPort: DECLARATION })));
    });
    await settle();
    expect(el.querySelector("[data-review-print]")).toBeNull();
    expect(requested).not.toContain("rad-izmisljeni-a");
  });

  it("rechecks a returned work on tab resume and ignores an older response", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const visibility = (value: boolean) => {
      hidden.mockReturnValue(value);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    let resolve!: (value: HeaderRead) => void;
    const slow = new Promise<HeaderRead>(done => { resolve = done; });
    const returned: HeaderRead = { kind: "ready", header: { ...READY.header,
      facts: { ...READY.header.facts, state: "nije_predano", receipt: null, revisionDue: { round: 1, dueAt: null } },
    } };
    const header = vi.fn<ReviewReads["header"]>().mockResolvedValueOnce(READY).mockReturnValueOnce(slow).mockResolvedValue(returned);
    try {
      const el = await mount(reads({ header }));
      expect(el.querySelector("[data-review-print]")).not.toBeNull();
      await act(async () => { visibility(true); });
      expect(header).toHaveBeenCalledTimes(1);
      await act(async () => { visibility(false); });
      await act(async () => { visibility(false); });
      expect(header).toHaveBeenCalledTimes(2);
      expect(el.querySelector("[data-review-print]")).toBeNull();
      await act(async () => { visibility(true); visibility(false); });
      expect(header).toHaveBeenCalledTimes(3);
      await act(async () => { resolve(READY); });
      await settle();
      expect(el.textContent).toContain(t.awaitingReceipt);
      expect(el.querySelector("[role=tab]")).toBeNull();
      await act(async () => {
        window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
        visibility(true);
        visibility(false);
      });
      expect(header).toHaveBeenCalledTimes(3);
      await act(async () => { window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); });
      expect(header).toHaveBeenCalledTimes(4);
    } finally {
      hidden.mockRestore();
    }
  });

  it("offers the observed session outside the tab panels and keeps the selected tab in replay links", async () => {
    const item = { from: "2026-11-02T13:00:00.000Z", to: "2026-11-02T14:00:00.000Z" };
    const el = await mount(reads({ summary: () => ok({
      ...SUMMARY, sessions: { ...SUMMARY.sessions, count: 1, items: [item] },
    } as never) }));
    const lane = el.querySelector<HTMLAnchorElement>('[data-review-sessions] a[href*="sesija="]');
    expect(lane?.closest("[hidden]")).toBeNull();
    expect(lane?.querySelector("canvas")).toBeTruthy();
    expect(lane?.getAttribute("href")).toBe("/aplikacija/nastavnik/rad/rad-izmisljeni-b/reprodukcija?iz=review&kartica=sazetak&sesija=" + encodeURIComponent(item.from));
    const declaration = [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((button) => button.textContent === t.tabDeclaration)!;
    await act(async () => { declaration.click(); });
    expect(lane?.getAttribute("href")).toContain("kartica=izjava");
  });

  it("PG-1/PG-10: shows the context header, the grade in Merlin and Studomat and the tab from the address", async () => {
    const el = await mount(reads());
    expect(el.querySelector("[data-review-sessions] canvas")).toBeNull();
    // The page frame holds the context as the line under the one h1.
    expect(el.querySelector("h1 + p")?.textContent).toBe("Kolegij A, zadatak „Lokalni mediji”");
    expect(el.querySelector("h1")?.textContent).toBe("Student A, Esej „Lokalni mediji”");
    expect(el.querySelector("[data-review-state]")?.textContent).toContain("rok 30.11.2026.");
    expect(el.querySelector("[data-review-grade]")?.textContent).toContain(t.gradeExternal);
    const tabs = [...el.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent)).toEqual([t.tabText, t.tabSummary, t.tabOrigin, t.tabReplay, t.tabCompare, t.tabDeclaration]);
    expect(el.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe(t.tabSummary);
    expect(el.querySelector('a[data-step="prev"]')?.getAttribute("href")).toBe("/aplikacija/nastavnik/rad/rad-izmisljeni-a/pregled?kartica=sazetak");
    expect(el.textContent).toContain(t.next);
    expect(el.querySelector('a[data-step="next"]')).toBeNull();
    expect(el.textContent).toContain(t.backToTask);
  });

  it("PG-1: another tab goes into the address and into the previous work's link", async () => {
    const el = await mount(reads());
    const declaration = [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => b.textContent === t.tabDeclaration)!;
    await act(async () => { declaration.click(); });
    expect(window.location.search).toBe("?kartica=izjava");
    expect(el.querySelector('a[data-step="prev"]')?.getAttribute("href")).toBe("/aplikacija/nastavnik/rad/rad-izmisljeni-a/pregled?kartica=izjava");
  });

  it.each(["complete", "reported", "observed", "mixed", "empty", "unavailable"])(
    "PG-4 labels only a known overall record state as derived (%s)", async (mode) => {
      const nextStartedAt = "2026-10-19T08:41:00.000Z";
      const observed = mode === "observed" || mode === "mixed";
      const reported = mode === "reported" || mode === "mixed";
      const sessions = mode === "empty" ? [] : [{ from: nextStartedAt, to: nextStartedAt }];
      const summary: ReviewReads["summary"] = async () => mode === "unavailable" ? { kind: "unavailable" } : {
        kind: "ok", value: {
          ...SUMMARY,
          sessions: { ...SUMMARY.sessions, items: sessions, count: sessions.length },
          pastes: { ...SUMMARY.pastes, listed: [] },
          gaps: { evidenceKind: "observed", items: observed ? [{ previousEndedAt: "2026-10-19T08:40:00.000Z", nextStartedAt }] : [] },
          ...(reported && { stepsNotReceived: { evidenceKind: "declared", items: [{ nextStartedAt }] } }),
          recordState: observed || reported ? "has_gaps" : "complete",
        },
      };
      const el = await mount(reads({ summary }));
      const part = el.querySelector('[data-part="pg-record"]')!;
      if (mode === "empty" || mode === "unavailable") {
        expect(part.textContent).toContain(mode === "empty" ? t.recordEmpty : t.partError(t.recordHeading));
        expect(part.textContent).not.toContain(n10Messages.derived);
        return;
      }
      const line = part.querySelector("p")!.textContent;
      expect(line).toContain(mode === "complete" ? t.recordComplete : t.recordGaps(mode === "mixed" ? 2 : 1));
      expect(line).toContain(n10Messages.derived);
    },
  );

  it("PG-4 and PG-5 retry both projections before showing the count and link of a later transfer", async () => {
    const older = { ...FAKE_COMPLETE, sessions: { ...FAKE_COMPLETE.sessions, count: 1, items: FAKE_COMPLETE.sessions.items.slice(0, 1) } };
    let latest = false;
    const summary = vi.fn(() => ok(latest ? FAKE_COMPLETE : older));
    const details = vi.fn(() => ok({ summary: FAKE_COMPLETE, details: FAKE_DETAILS }));
    const el = await mount(reads({ summary, details }));
    const transfers = () => el.querySelector('[data-part="pg-assistant"]')!;
    const place = () => el.querySelector('[data-nf5="PG-5"]')!;
    const links = () => [...place().querySelectorAll<HTMLAnchorElement>("a[data-jump]")].map(link => link.dataset.jump);
    expect(transfers().getAttribute("data-state")).toBe("error");
    expect(links()).not.toContain(FAKE_DETAILS.keyEvents[0]!.at.from);
    expect(links()).toContain(FAKE_COMPLETE.pastes.listed[0]!.at.from);
    latest = true;
    for (const section of [transfers(), place()]) {
      const counts = [summary.mock.calls.length, details.mock.calls.length];
      await act(async () => { section.querySelector("button")!.click(); });
      await settle();
      expect([summary.mock.calls.length, details.mock.calls.length]).toEqual(counts.map(n => n + 1));
    }
    expect(transfers().getAttribute("data-state")).toBe("ready");
    expect(links()).toContain(FAKE_DETAILS.keyEvents[0]!.at.from);
  });

  it("PG-4: a part the server does not give has no retry; a failed part says it and recovers", async () => {
    let fail = true;
    const matchCall: MatchCall = async (): Promise<MatchRead> => (fail ? { kind: "unavailable" }
      : { kind: "ready", percent: 4, findings: [{ segmentRef: "s1", conversationId: "00000000-0000-4000-8000-0000000000c1",
        messageId: "00000000-0000-4000-8000-0000000000f1", runWords: 12, recordedAt: "2026-11-01T10:00:00.000Z", attachedAt: "2026-11-02T10:00:00.000Z" }] });
    const el = await mount(reads(), matchCall);
    const rules = el.querySelector('[data-part="pg-rules"]')!;
    expect(rules.getAttribute("data-state")).toBe("notGiven");
    expect(rules.textContent).toContain(t.notGiven);
    expect(rules.querySelector("button")).toBeNull();
    const match = el.querySelector('[data-part="pg-match"]')!;
    expect(match.querySelector('[role="alert"]')?.textContent).toBe(t.partError(t.matchHeading));
    expect(el.querySelector('[data-part="pg-record"]')?.textContent).toContain(t.recordComplete);
    for (const note of [measure.sessions, measure.gaps, measure.pastes]) {
      expect(el.querySelector('[data-part="pg-record"]')?.textContent).toContain(note);
    }
    expect(el.textContent).not.toContain(measure.attached);
    expect(el.querySelector('[data-part="pg-rhythm"]')).toBeNull();
    fail = false;
    await act(async () => { match.querySelector("button")!.click(); });
    await settle();
    const again = el.querySelector('[data-part="pg-match"]')!;
    expect(again.getAttribute("data-state")).toBe("ready");
    expect(el.querySelector('[data-part="pg-assistant"]')?.textContent).toContain(measure.attached);
    expect(again.textContent).toContain("4 % svih zabilježenih unosa u radu, nije dokaz autorstva");
    expect(el.querySelector('[data-part="pg-assistant"]')?.textContent).toContain(`${t.assistantConversations}1`);
  });

  it("PG-14: a conversation names the Asistent, never the provider or model", async () => {
    const el = await mount(reads());
    const open = [...el.querySelectorAll("button")].find((b) => b.textContent === "Pregledaj razgovor")!;
    await act(async () => { open.click(); });
    expect(document.body.textContent).toContain("Asistent");
    expect(document.body.textContent).not.toContain("Model Z");
  });

  it("an unavailable header says so and reads again on retry", async () => {
    let answer: HeaderRead = { kind: "unavailable" };
    const el = await mount(reads({ header: async () => answer }));
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(t.error);
    answer = READY;
    await act(async () => { el.querySelector("button")!.click(); });
    await settle();
    expect(el.querySelector("h1")?.textContent).toBe("Student A, Esej „Lokalni mediji”");
  });
});
