// @vitest-environment jsdom
// PROC-META-WEB: the "Podaci iz datoteke" section under each imported version, over a stand-in client. Invented works only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LOCALE_KEY } from "../../../i18n";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { StageVersions, WorkVersions } from "./StageVersions";
import { statedMinute } from "./FileFacts";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const W = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const M1 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const V1 = "9c4a6f85-bf4d-4ea1-8a5c-3d4e5f607182";
const V2 = "ad5b7096-c05e-4fb2-9b6d-4e5f60718293";
const NOTE = "Ove podatke navodi sama datoteka. Mogu biti netočni ili izmijenjeni i nisu dokaz autorstva.";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const version = (versionId: string, sharedMinute: string | null) => ({
  versionId, milestoneId: M1, source: "import", evidenceKind: "imported", fileFormat: "docx", rawByteLength: 900,
  confirmedMinute: "2026-12-07T09:00:00.000Z", sharedMinute,
});
const FULL = { createdAt: "2026-11-02T08:15Z", modifiedAt: "2026-11-20T20:03Z", editingMinutes: 134, revisionCount: 7,
  application: "Microsoft Word", applicationVersion: "16.0000", trackedChangeCount: 3, rsidCount: 3 };
const PART = { createdAt: "2026-10-30T09:12", modifiedAt: null, editingMinutes: 1563, revisionCount: 12,
  application: "other", applicationVersion: null, trackedChangeCount: 0, rsidCount: null };
type Input = { params?: Record<string, string> };

function server(over: Record<string, (input: Input) => unknown> = {}) {
  const table: Record<string, (input: Input) => unknown> = {
    "work.milestone-versions.get": () => ok({ versions: [version(V2, null), version(V1, "2026-12-07T09:10:00.000Z")] }),
    "work.milestone-versions.file-facts.get": ({ params }) =>
      ok({ versionId: params!.versionId, source: "import", statedBy: "file", facts: params!.versionId === V1 ? FULL : PART }),
    ...over,
  };
  return vi.fn(async (id: string, input: Input) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
}

describe("FileFacts", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; window.localStorage.clear(); });
  const settle = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call, student: boolean, onSessionEnd?: () => void) => {
    const host = document.body.appendChild(document.createElement("main"));
    root = createRoot(host);
    act(() => root!.render(h(LocaleProvider, { call: (async () => ({ ok: false, status: 404 })) as never, children:
      h(WorkVersions, { documentId: W, call, student, onSessionEnd, children: h("ul", null, h("li", null, h(StageVersions, { milestoneId: M1, stage: "Nacrt", level: 4 }))) }) })));
    await settle();
    return host;
  };
  const sections = () => [...document.querySelectorAll<HTMLDetailsElement>("details")];
  const open = async (details: HTMLDetailsElement) => {
    await act(async () => { details.open = true; details.dispatchEvent(new Event("toggle")); });
    await settle();
  };
  const factCalls = (call: ReturnType<typeof vi.fn>) => call.mock.calls.filter((c) => c[0] === "work.milestone-versions.file-facts.get");

  it("is collapsed under every version, sent or not, and reads nothing until it is opened", async () => {
    const call = server();
    await mount(call, true);
    expect(sections()).toHaveLength(2);
    expect(sections().every((d) => !d.open)).toBe(true);
    expect(sections()[0]!.querySelector("summary")?.textContent).toBe("Podaci iz datoteke");
    expect(factCalls(call)).toHaveLength(0);
  });

  it("shows the stated facts and the fixed note, the same to the student and the teacher", async () => {
    const seen: string[] = [];
    for (const student of [true, false]) {
      const call = server();
      const host = await mount(call, student);
      await open(sections()[1]!);
      expect(factCalls(call)[0]![1]).toMatchObject({ params: { documentId: W, versionId: V1 } });
      const text = sections()[1]!.textContent!;
      expect(text).toContain(NOTE);
      for (const part of ["2. 11. 2026. 09:15", "20. 11. 2026. 21:03", "134 min", "Microsoft Word", "16.0000"]) expect(text).toContain(part);
      expect([...sections()[1]!.querySelectorAll("dt")].map((e) => e.textContent)).toHaveLength(8);
      seen.push(text);
      expect(host.querySelector("[role=alert]")).toBeNull();
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
    expect(seen[0]).toBe(seen[1]);
  });

  it("says plainly what the file does not state, and shows no judgement", async () => {
    const host = await mount(server(), false);
    await open(sections()[0]!);
    const text = sections()[0]!.textContent!;
    expect(text).toContain("Datoteka navodi: zadnja izmjena");
    expect(text.match(/Datoteka to ne navodi/g)).toHaveLength(3);
    expect(text).toContain("Drugi program");
    expect(text).toContain("30. 10. 2026. 09:12");
    expect(text).toContain("1563 min");
    expect(host.textContent).not.toMatch(/sumnjiv|naglo|upozor|\d+\s*%/i);
    expect(sections()[0]!.querySelector("svg, img, [role=img]")).toBeNull();
    const result = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });

  it("reads each version once, and only the one that is opened", async () => {
    const call = server();
    await mount(call, true);
    await open(sections()[1]!);
    await act(async () => { sections()[1]!.open = false; sections()[1]!.dispatchEvent(new Event("toggle")); });
    await open(sections()[1]!);
    expect(factCalls(call)).toHaveLength(1);
  });

  it("a version with no facts says so; an unavailable read offers a retry that reads again", async () => {
    let n = 0;
    const call = server({ "work.milestone-versions.file-facts.get": ({ params }) => {
      if (params!.versionId === V2) return { ok: false, status: 404, code: "not_found" };
      return n++ === 0 ? { ok: false, status: 503, code: "unavailable" } : ok({ versionId: V1, source: "import", statedBy: "file", facts: FULL });
    } });
    await mount(call, true);
    await open(sections()[0]!);
    expect(sections()[0]!.textContent).toContain("Za ovu verziju nema podataka iz datoteke.");
    await open(sections()[1]!);
    expect(sections()[1]!.querySelector("[role=alert]")?.textContent).toBe("Podaci iz datoteke trenutačno nisu dostupni.");
    const retry = [...sections()[1]!.querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno")!;
    await act(async () => { retry.click(); });
    await settle();
    expect(sections()[1]!.textContent).toContain("Microsoft Word");
    expect(factCalls(call)).toHaveLength(3);
  });

  it("refuses an answer about another version or one that the file does not state", async () => {
    for (const body of [{ versionId: V2, source: "import", statedBy: "file", facts: FULL }, { versionId: V1, source: "import", statedBy: "server", facts: FULL }]) {
      const host = await mount(server({ "work.milestone-versions.file-facts.get": () => ok(body) }), true);
      await open(sections()[1]!);
      expect(sections()[1]!.textContent).not.toContain("Microsoft Word");
      expect(host.querySelector("[role=alert]")).not.toBeNull();
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });

  it("an ended session is passed on, not shown as empty facts", async () => {
    const end = vi.fn();
    await mount(server({ "work.milestone-versions.file-facts.get": () => ({ ok: false, status: 401, code: "unauthorized" }) }), true, end);
    await open(sections()[1]!);
    expect(end).toHaveBeenCalled();
  });

  it("speaks English with the same note", async () => {
    window.localStorage.setItem(LOCALE_KEY, "en");
    await mount(server(), false);
    await act(async () => { await Promise.resolve(); });
    await settle();
    await open(sections()[1]!);
    const text = sections()[1]!.textContent!;
    expect(sections()[1]!.querySelector("summary")?.textContent).toBe("Data from the file");
    expect(text).toContain("This information is stated by the file itself. It may be inaccurate or altered and is not proof of authorship.");
    expect(text).toContain("The file states: editing time");
  });

  it("states a time with a zone on the Zagreb clock and one without as written", () => {
    expect(statedMinute("2026-11-02T08:15Z")).toBe("2. 11. 2026. 09:15");
    expect(statedMinute("2026-07-02T08:15:30+02:00")).toBe("2. 7. 2026. 08:15");
    expect(statedMinute("2026-10-30T09:12")).toBe("30. 10. 2026. 09:12");
    expect(statedMinute("neispravno")).toBe("neispravno");
  });
});
