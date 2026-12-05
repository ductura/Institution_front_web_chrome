// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import type { VersionText } from "../../student/time-machine/model";
import { compareWithCurrent } from "./compare-current";
import { workHistoryHr as t } from "./messages.hr";
import { WorkHistoryDialog } from "./WorkHistoryDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const roots: Root[] = [];
afterEach(() => {
  act(() => { roots.splice(0).forEach((root) => root.unmount()); });
  document.body.replaceChildren();
});
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const noComparison = (async () => ({ ok: true, body: { versions: [], nextBeforeRevision: null } })) as unknown as ComparisonApi;
const p = (text: string) => ({ kind: "paragraph" as const, text });

describe("compareWithCurrent", () => {
  it("keeps equal blocks, marks changed words and whole added or removed blocks", () => {
    const result = compareWithCurrent([p("Isti odlomak."), p("Stari tekst ovdje."), p("Nestaje.")], [p("Isti odlomak."), p("Novi tekst ovdje.")]);
    expect(result.changed).toBe(true);
    const kinds = (kind: string) => result.parts.filter((x) => x.kind === kind).map((x) => x.text);
    expect(kinds("removed")).toEqual(["Stari", "Nestaje."]);
    expect(kinds("added")).toEqual(["Novi"]);
    expect(kinds("same")).toContain("Isti odlomak.");
  });

  it("reports no change for equal texts", () => {
    expect(compareWithCurrent([p("Jedan.")], [p("Jedan.")]).changed).toBe(false);
  });
});

describe("WorkHistoryDialog, comparison with the current text", () => {
  const mount = async (readCurrent?: () => VersionText) => {
    const el = document.createElement("div");
    document.body.append(el);
    const root = createRoot(el);
    roots.push(root);
    await act(async () => {
      root.render(createElement(WorkHistoryDialog, { open: true, onClose: () => undefined, documentId: "dok-1", port: fakeTimeMachinePort(),
        client: noComparison, replayHref: "/r", ...(readCurrent ? { readCurrent } : {}) }));
    });
    await settle();
    return el;
  };
  const buttons = (el: HTMLElement) => [...el.querySelectorAll("button")].filter((b) => b.textContent === t.compareCurrent);

  it("offers no comparison without a current text", async () => {
    expect(buttons(await mount())).toHaveLength(0);
  });

  it("offers it per version and shows the difference to the current text, then goes back", async () => {
    const el = await mount(() => ({ kind: "ready", blocks: [{ kind: "heading", text: "Uvod", level: 1 }, p("Izmišljeni odlomak novog teksta.")] }));
    expect(buttons(el)).toHaveLength(3);
    await act(async () => { buttons(el)[0]!.click(); });
    await settle();
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.compareCurrentTitle("Verzija 3"));
    const shown = el.querySelector("[data-current-comparison='3']")!;
    expect(shown.querySelector("del")?.textContent).toContain("verzije");
    expect(shown.textContent).toContain("novog");
    const back = [...el.querySelectorAll("button")].find((b) => b.textContent === t.back)!;
    await act(async () => { back.click(); });
    expect(el.querySelector("dialog h2")?.textContent).toBe(t.title);
  });

  it("says when the version equals the current text", async () => {
    const el = await mount(() => ({ kind: "ready", blocks: [{ kind: "heading", text: "Uvod", level: 1 }, p("Izmišljeni odlomak verzije 3.")] }));
    await act(async () => { buttons(el)[0]!.click(); });
    await settle();
    expect(el.textContent).toContain(t.compareCurrentNoChanges);
  });
});
