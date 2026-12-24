// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { DOCUMENT, FAKE_FINDING, fakeMatchCall } from "../../../shared/provenance/fake-match";
import type { MatchRead } from "../../../shared/provenance/match-model";
import type { OriginRead } from "../../../shared/provenance/origin";
import { EMPTY_PORT } from "../../../shared/report-exclusions/fake";
import { originText } from "../../../shared/provenance/origin-messages.hr";
import { OriginBody } from "./OriginBody";
import { readOfParts } from "../../../shared/provenance/composition-parts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABEL = "Podudara se s odgovorom pomoćnika";
// Invented composition of the student's own work: 96 % typed, 4 % matching an answer of the assistant.
const parts = (match: number) => ["typed", "assistant_inserted", "assistant_match", "imported_file", "pasted_known", "pasted_unknown"]
  .map((kind) => ({ kind, percent: kind === "typed" ? 100 - match : kind === "assistant_match" ? match : 0 }));

// The composition's card: a Card section headed by its h2.
const composition = (host: HTMLElement) => [...host.querySelectorAll("section > h2")].filter((h2) => h2.textContent === originText.compositionHeading);

// PIL-P1-PODUDARANJE-KARTA (P-1 rule 2.2): the student's /rad/<id>/podrijetlo draws the same section as the teacher's map.
describe("student's Podrijetlo teksta with the assistant match", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (read: OriginRead | null, match: MatchRead) => {
    const { call, calls } = fakeMatchCall(match);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(OriginBody, { read, onRetry: () => {}, documentId: DOCUMENT, matchCall: call, exclusionsPort: EMPTY_PORT })); });
    return { host, calls, section: host.querySelector('[data-assistant-match="ready"]') };
  };

  it("composition ready, match found: the share once and the attached conversation, under an h2", async () => {
    const { host, calls, section } = await mount(readOfParts(parts(4)), { kind: "ready", percent: 4, findings: [FAKE_FINDING] });
    expect(calls).toEqual([DOCUMENT]);
    expect(host.textContent?.split(`${LABEL}, 4 %`)).toHaveLength(2);
    expect(section?.querySelector("[data-assistant-match-share]")).toBeNull();
    expect(section?.querySelectorAll("tbody tr")).toHaveLength(1);
    expect(section?.querySelector("h2")).not.toBeNull();
  });

  it("flag off (match none): the section does not exist", async () => {
    const { host, section } = await mount(readOfParts(parts(0)), { kind: "none" });
    expect(section).toBeNull();
    expect(host.querySelector("[data-assistant-match]")).toBeNull();
    expect(host.textContent).not.toContain(LABEL);
  });

  it("composition empty: a finding without a share is shown, as in the teacher's map", async () => {
    const empty = readOfParts(parts(0).map((p) => ({ ...p, percent: 0 })));
    expect(empty).toEqual({ kind: "empty" });
    const { section } = await mount(empty, { kind: "ready", percent: 0, findings: [FAKE_FINDING] });
    expect(section?.querySelector("[data-assistant-match-share]")?.textContent).toBe(LABEL);
    expect(section?.textContent).not.toContain("%");
  });

  it("composition unavailable or not read yet: no section and no read of the match", async () => {
    for (const read of [null, { kind: "unavailable" }, { kind: "notFound" }, { kind: "signedOut" }] as const) {
      const { host, calls } = await mount(read, { kind: "ready", percent: 4, findings: [FAKE_FINDING] });
      expect(host.querySelector("[data-assistant-match]")).toBeNull();
      expect(calls).toEqual([]);
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });

  // The glass panel belongs to the section: an answer that draws nothing must not leave an empty panel behind.
  it("draws no empty panel when the match draws nothing (none, loading, not found, signed out)", async () => {
    for (const match of [{ kind: "none" }, { kind: "notFound" }, { kind: "signedOut" }] as const) {
      const { host } = await mount(readOfParts(parts(0)), match);
      // The composition is its own card (Card, h2 "Sastav teksta"); no glass panel is left empty behind it.
      expect(composition(host)).toHaveLength(1);
      const panels = [...host.querySelectorAll(".sec-panel")];
      expect(panels).toHaveLength(0);
      for (const panel of panels) expect(panel.textContent?.trim()).not.toBe("");
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });

  it("loading match (call not answered yet) leaves only the composition panel", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const pending = () => new Promise<MatchRead>(() => {});
    await act(async () => { root?.render(h(OriginBody, { read: readOfParts(parts(4)), onRetry: () => {}, documentId: DOCUMENT, matchCall: pending })); });
    expect(composition(host)).toHaveLength(1);
    expect(host.querySelectorAll(".sec-panel")).toHaveLength(0);
  });

  it("match ready or unavailable: the section itself is the second panel, with content", async () => {
    for (const [match, marker] of [[{ kind: "ready", percent: 4, findings: [FAKE_FINDING] }, "ready"], [{ kind: "unavailable" }, "unavailable"]] as const) {
      const { host } = await mount(readOfParts(parts(4)), match);
      expect(composition(host)).toHaveLength(1);
      expect(host.querySelectorAll(".sec-panel")).toHaveLength(1);
      const own = host.querySelector(`[data-assistant-match="${marker}"]`);
      expect(own?.classList.contains("sec-panel")).toBe(true);
      expect(own?.textContent?.trim()).not.toBe("");
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });
});
