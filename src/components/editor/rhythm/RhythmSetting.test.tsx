// @vitest-environment jsdom
// PIL-P1-RITAM-PREKIDAC: the student sees the server's setting with its level and who set it, has
// no switch and no deletion. The ports are fakes.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms";
import type { RhythmPort, RhythmSettingAnswer } from "../../../client/input-rhythm";
import { createFakeRhythmPort } from "../../../client/input-rhythm-fake";
import { inputRhythmHr as t } from "../../../lib/i18n/messages.hr";
import { WhatIsRecorded } from "../help/what-is-recorded";
import { RhythmSetting, setByText } from "./RhythmSetting";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEACHER = { role: "teacher", name: "Iva Ogledna" } as const;

function port(setting: RhythmSettingAnswer) {
  return {
    recording: vi.fn(async () => setting.kind === "ready" && setting.state.enabled),
    setting: vi.fn(async () => setting),
    send: vi.fn(async () => undefined),
  } satisfies RhythmPort;
}

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

async function render(node: React.ReactNode): Promise<HTMLElement> {
  const el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  await act(async () => { root!.render(node); });
  return el;
}

const byTestId = (el: HTMLElement, id: string) => el.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;

describe("rhythm setting for the student", () => {
  it("shows the server's state, its level and who set it, and offers no switch", async () => {
    const p = port({ kind: "ready", state: { enabled: false, level: "course", changedBy: TEACHER, changedAt: "2026-11-23T08:00:00.000Z" } });
    const el = await render(<RhythmSetting port={p} documentId="doc-1" />);
    expect(p.setting).toHaveBeenCalledWith("doc-1");
    expect(byTestId(el, "rhythm-setting-state")).toBe(t.off);
    expect(byTestId(el, "rhythm-setting-level")).toBe("Postavka predmeta. Zadnja promjena: nastavnik Iva Ogledna, 23. 11. 2026.");
    expect(el.querySelector('input[type="checkbox"]')).toBeNull();
    expect(el.textContent).toContain(t.whoDecides);
  });

  it("says that the faculty switched the recording off, and names no teacher (D-338)", async () => {
    const p = port({ kind: "ready", state: { enabled: false, level: null, changedBy: null, changedAt: "2026-12-01T09:30:00.000Z", offByFaculty: true } });
    const el = await render(<RhythmSetting port={p} documentId="doc-1" />);
    expect(byTestId(el, "rhythm-setting-state")).toBe(t.off);
    expect(byTestId(el, "rhythm-setting-level")).toBe("Bilježenje ritma isključio je fakultet.");
    expect(el.textContent).not.toContain(t.levels.unknown);
    expect(el.textContent).toContain("Ritam unosa može isključiti nastavnik ili fakultet.");
  });

  it("is on by default and says so, with the level of the default", async () => {
    const el = await render(<RhythmSetting port={createFakeRhythmPort()} documentId="doc-1" />);
    expect(byTestId(el, "rhythm-setting-state")).toBe(t.on);
    expect(byTestId(el, "rhythm-setting-level")).toBe(t.levels.default);
  });

  it("negative control: an unavailable setting is not shown as on or off", async () => {
    const el = await render(<RhythmSetting port={port({ kind: "unavailable" })} documentId="doc-1" />);
    expect(byTestId(el, "rhythm-setting-unknown")).toBe(t.unknown);
    expect(byTestId(el, "rhythm-setting-state")).toBeNull();
  });

  it("offers no deletion and says how long the rhythm is kept and whom to ask", async () => {
    const el = await render(<RhythmSetting port={createFakeRhythmPort()} documentId="doc-1" />);
    expect(el.querySelector("button")).toBeNull();
    expect(byTestId(el, "rhythm-kept")).toBe("Ritam se čuva uz rad i briše zajedno s njim. Brisanje osobnih podataka možete zatražiti u referadi svog fakulteta.");
  });

  it("says an ended session as such, without a redirect, and offers nothing else", async () => {
    const el = await render(<RhythmSetting port={port({ kind: "signedOut" })} documentId="doc-1" />);
    const alert = el.querySelector('[data-testid="rhythm-setting-signed-out"]');
    expect(alert?.textContent).toBe(t.signedOut);
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(byTestId(el, "rhythm-setting-unknown")).toBeNull();
    expect(el.querySelector("a, button")).toBeNull();
  });

  it("negative control: 404 and 503 (unavailable) never say the session ended", async () => {
    const el = await render(<RhythmSetting port={port({ kind: "unavailable" })} documentId="doc-1" />);
    expect(byTestId(el, "rhythm-setting-unknown")).toBe(t.unknown);
    expect(el.textContent).not.toContain(t.signedOut);
    expect(el.querySelector('[data-testid="rhythm-setting-signed-out"]')).toBeNull();
  });

  it("words every level, clear of forbidden terms", () => {
    expect(setByText({ enabled: true, level: "default", changedBy: null, changedAt: null })).toBeNull();
    expect(setByText({ enabled: false, level: null, changedBy: { role: "mentor", name: null }, changedAt: null })).toBe("Zadnja promjena: mentor.");
    // The faculty's calendar day: 23:30 UTC on 23. 11. is already 24. 11. in Zagreb.
    expect(setByText({ enabled: false, level: "course", changedBy: TEACHER, changedAt: "2026-11-23T23:30:00.000Z" }))
      .toBe("Zadnja promjena: nastavnik Iva Ogledna, 24. 11. 2026.");
    expect(findForbiddenTerms(JSON.stringify(t), "hr")).toEqual([]);
  });
});

describe("what is recorded dialog", () => {
  it("reads the setting of the open work through the port it is given", async () => {
    const p = port({ kind: "ready", state: { enabled: true, level: "assignment", changedBy: TEACHER, changedAt: "2026-11-22T10:00:00.000Z" } });
    const el = await render(<WhatIsRecorded documentId="doc-7" port={p} />);
    expect(p.setting).toHaveBeenCalledWith("doc-7");
    expect(byTestId(el, "rhythm-setting-level")).toContain(t.levels.assignment);
  });

  it("without an open work it asks nothing and says the setting is not available", async () => {
    const p = port({ kind: "ready", state: { enabled: true, level: "default", changedBy: null, changedAt: null } });
    const el = await render(<WhatIsRecorded port={p} />);
    expect(p.setting).not.toHaveBeenCalled();
    expect(byTestId(el, "rhythm-setting-unknown")).toBe(t.unknown);
  });
});
