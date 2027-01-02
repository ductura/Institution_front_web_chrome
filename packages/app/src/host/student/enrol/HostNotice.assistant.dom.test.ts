// @vitest-environment jsdom
// ASIST-S1: the "Što se bilježi" list names the Assistant's conversations only when the Assistant works. Invented data.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { studentHostHr as t } from "../i18n/messages.hr.ts";
import HostNotice from "./HostNotice";
import { noticeTools } from "../../../../../../src/components/student/obavijest/notice-tools";
import { submitText } from "../submission/submit/messages.hr";
import { noticeText } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const base = {
  assignmentId: "00000000-0000-4000-8000-000000000001", versionNo: 1, templateVersion: 2, title: "Ogledni zadatak", instructions: "Upute.",
  workType: "essay", evidenceProfile: "basic", opensAt: "2020-01-01T00:00:00.000Z", dueAt: "2099-01-01T00:00:00.000Z",
  aiPolicy: "partially_allowed", aiPurposes: ["proofreading"], wordMin: null, wordMax: null, acknowledgedAt: null,
} as const;

async function render(view: Record<string, unknown>, probe: (host: HTMLElement) => string) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const props = { view, timing: "open", editorHref: "/x", backHref: "/y", onReload: () => {}, onOpenWork: () => {} };
  await act(async () => { root.render(h(HostNotice, props as never)); });
  const out = probe(host);
  act(() => root.unmount());
  return out;
}

const textOf = (view: Record<string, unknown>) => render(view, (host) => host.textContent ?? "");

describe("HostNotice and the Assistant", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  it("lists the conversations when the Assistant works, also in the summary-only variant", async () => {
    expect(await textOf({ ...base })).toContain(t.student.recordedAssistant);
    expect(await textOf({ ...base, aiSummaryOnly: true })).toContain(t.student.recordedAssistant);
  });
  it("leaves them out when tools are prohibited or no purpose is allowed", async () => {
    expect(await textOf({ ...base, aiPolicy: "prohibited", aiPurposes: [] })).not.toContain(t.student.recordedAssistant);
    expect(await textOf({ ...base, aiPurposes: [] })).not.toContain(t.student.recordedAssistant);
  });
});

describe("HostNotice E-6 prototype parity", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  it("shows the course eyebrow above the title only when the course is known", async () => {
    const lead = (view: Record<string, unknown>) => render(view, (host) => host.querySelector("section[aria-label] > :first-child")?.tagName ?? "");
    expect(await lead({ ...base, courseName: "Ogledni kolegij" })).toBe("P");
    expect(await lead({ ...base })).toBe("H2");
  });
  it("says the no-verdict line as a note paragraph, not a list item", async () => {
    const found = await render({ ...base }, (host) => {
      const note = [...host.querySelectorAll("p")].find((p) => p.textContent === t.student.teacher.noVerdict);
      return `${note !== undefined}|${[...host.querySelectorAll("li")].some((li) => li.textContent === t.student.teacher.noVerdict)}`;
    });
    expect(found).toBe("true|false");
  });
});

describe("HostNotice rule source (F4-STU-R08)", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  it("names the mentor and course and says the rule differs only when the server says so", async () => {
    const full = await textOf({ ...base, courseName: "Ogledni kolegij", mentorName: "Ogledna Mentorica", differsFromFacultyRules: true });
    expect(full).toContain("Pravilo je postavio Ogledna Mentorica.");
    expect(full).toContain("Kolegij: Ogledni kolegij.");
    expect(full).toContain("Razlikuje se od pravila fakulteta.");
  });
  it("claims nothing about the faculty rule when the field is false, null or absent", async () => {
    for (const extra of [{ differsFromFacultyRules: false }, { differsFromFacultyRules: null, courseName: null, mentorName: null }, {}]) {
      const text = await textOf({ ...base, ...extra });
      expect(text).not.toContain("Razlikuje se od pravila fakulteta");
      expect(text).toContain("Pravilo je postavio nastavnik kolegija.");
      expect(text).not.toContain("Kolegij:");
    }
  });
});

describe("HostNotice purpose reasons (ED-D-SVRHE)", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  it("puts the teacher's reason under its × line and nowhere for an allowed purpose", async () => {
    const view = { ...base, aiPurposeReasons: { translation: "Prevodite sami.", proofreading: "ne prikazuje se" } };
    const found = await render(view, (host) => {
      const line = Array.from(host.querySelectorAll("li")).find((li) => li.textContent?.includes("Prevodite sami."));
      return [line?.querySelector("[aria-hidden]")?.textContent ?? "", host.textContent?.includes("ne prikazuje se") ? "shown" : "hidden"].join("|");
    });
    expect(found).toBe("×|hidden");
  });
});

describe("HostNotice names the tool rule (AI-RAZINA-OBAVIJEST-IME)", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const level = (view: Record<string, unknown>) =>
    render(view, (host) => `${host.querySelector("[data-ai-level]")?.textContent ?? ""}|${host.querySelectorAll("[data-ai-level]").length}`);
  it("names each rule in its own words, inside the tools section, so partly allowed and allowed no longer look alike", async () => {
    expect(await level({ ...base, aiPolicy: "prohibited", aiPurposes: [] })).toBe("Razina: alati nisu dopušteni.|1");
    expect(await level({ ...base })).toBe("Razina: alati su djelomično dopušteni.|1");
    expect(await level({ ...base, aiPolicy: "encouraged" })).toBe("Razina: alati su dopušteni.|1");
    const inTools = await render({ ...base }, (host) => String(host.querySelector("[data-ai-level]")?.closest("section")?.getAttribute("aria-labelledby")));
    expect(inTools).toBe("alati");
  });
  it("names nothing for a rule this app does not know", async () => {
    expect(await level({ ...base, aiPolicy: "experimental" })).toBe("|0");
    expect(await level({ ...base, aiPolicy: "toString" })).toBe("|0");
  });
});

describe("HostNotice and the faculty's rule about AI (FAK-10, D-340)", () => {
  afterEach(() => { document.body.innerHTML = ""; });
  const three = { ...base, templateVersion: 3 };
  const [old, now] = [noticeTools(2), noticeTools(3)];
  const toolLines = (view: Record<string, unknown>) =>
    render(view, (host) => String(host.querySelectorAll("section[aria-labelledby=alati] li").length));

  it("keeps every word of template 2, which students have confirmed", async () => {
    const text = await textOf({ ...base });
    for (const said of [old.heading, ...old.conditions, ...old.alwaysBanned, old.faculty!.summary, old.source]) expect(text).toContain(said);
    expect(text).not.toContain(now.source);
    expect(await toolLines({ ...base })).toBe("30");
  });
  it("explains the shared record and the limits of sender names before the first confirmation in template 4", async () => {
    const text = await textOf({ ...base, templateVersion: 4 });
    expect(text).toContain("svi sadašnji članovi tima vide cijelu reprodukciju rada");
    expect(text).toContain("prije svojeg ulaska");
    expect(text).toContain("ne dokazuje tko je osmislio tekst");
    expect(text).not.toMatch(/pokazivač|prisutnost|tko je što napisao/i);
    expect(await textOf({ ...base })).not.toContain("prije svojeg ulaska");
  });

  it("lists in template 3 only what the teacher set and says that the faculty's text is not entered", async () => {
    const text = await textOf(three);
    expect(text).toContain(now.source);
    expect(text).not.toMatch(/FPZG|GenUI|Pravilo fakulteta/);
    expect(await toolLines(three)).toBe("5");
  });
  it("never says that the faculty's rule is not entered next to saying that the assignment differs from it", async () => {
    const differs = await textOf({ ...three, differsFromFacultyRules: true });
    expect(differs).toContain(noticeText.differsFromFaculty);
    expect(differs).not.toContain(now.source);
    for (const known of [false, null]) {
      const text = await textOf({ ...three, differsFromFacultyRules: known });
      expect(text).toContain(now.source);
      expect(text).not.toContain(noticeText.differsFromFaculty);
    }
  });
  it("has no empty list of what is not allowed when the teacher allows every use", async () => {
    const all = ["formatting", "proofreading", "literature_search", "transcription", "translation"];
    expect(await textOf({ ...three, aiPurposes: all })).not.toContain(now.banned);
    expect(await textOf(three)).toContain(now.banned);
  });
});

describe("HostNotice and the rule for a late submission (5-M21)", () => {
  afterEach(() => { document.body.innerHTML = ""; vi.unstubAllGlobals(); });
  const rule = async (view: Record<string, unknown>, status: number, body: unknown) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
      asked.push(String(input));
      // OC-45: this assignment has no deduction for lateness.
      const points = String(input).endsWith("/points-rule");
      return new Response(JSON.stringify(points ? { lateDeduction: null, lateDeductionSetAt: null } : body), { status: points ? 200 : status, headers: { "content-type": "application/json" } });
    }));
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const props = { view, timing: "open", editorHref: "/x", backHref: "/y", onReload: () => {}, onOpenWork: () => {} };
    await act(async () => { root.render(h(HostNotice, props as never)); });
    await act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
    const lines = [...host.querySelectorAll("[data-late-rule]")].map((el) => el.textContent);
    act(() => root.unmount());
    expect(asked.filter((url) => url.endsWith(`/api/v1/student/assignments/${base.assignmentId}/late-rule`)).length).toBe(1);
    return lines;
  };
  const body = { lateSubmissionAllowed: true, consequence: "Najviša ocjena je dobar.", setAt: "2026-10-01T08:00:00.000Z" };
  const read = [submitText.lateRule.allowed, `${submitText.lateRule.consequence} Najviša ocjena je dobar.`];

  it("stands beside the deadline before the notice is confirmed and after it", async () => {
    expect(await rule({ ...base }, 200, body)).toEqual(read);
    expect(await rule({ ...base, acknowledgedAt: "2026-10-01T08:00:00.000Z" }, 200, body)).toEqual(read);
  });
  it("says a failed read and never holds the notice", async () => {
    expect(await rule({ ...base }, 503, { status: "unavailable" })).toEqual([submitText.lateRule.unavailable]);
  });
});
