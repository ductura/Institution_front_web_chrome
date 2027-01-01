// @vitest-environment jsdom
// D-332: a style, or a failed read of it, belongs to one submission and never stays for the next one. Invented data only.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import type { SubmissionStyle } from "../../shared/submission-styles";
import { useSubmissionStyle } from "./use-submission-style";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.hoisted(() => vi.fn());
vi.mock("../../shared/submission-styles", () => ({ readTeacherSubmissionStyle: read }));

it("waits again for the next submission and drops the earlier answer, also a failed or a late one", async () => {
  const waiting = new Map<string, (style: SubmissionStyle) => void>();
  read.mockImplementation((_call: unknown, _document: string, id: string) => new Promise((done) => { waiting.set(id, done); }));
  let shown: ReturnType<typeof useSubmissionStyle> = null;
  const Probe = ({ id }: { id: string | undefined }) => { shown = useSubmissionStyle("izmisljeni-rad", id); return null; };
  const root = createRoot(document.createElement("div"));
  const show = (id: string | undefined) => act(async () => { root.render(h(Probe, { id })); });
  const answer = (id: string, style: SubmissionStyle) => act(async () => { waiting.get(id)!(style); });

  await show("prva");
  expect(shown).toBeNull();
  await answer("prva", { kind: "failed" });
  expect(shown).toEqual({ kind: "error" });

  await show("druga");
  expect(shown).toBeNull();
  await show("treca");
  await answer("druga", { kind: "failed" });
  expect(shown).toBeNull();
  await answer("treca", { kind: "ready", citationStyle: "ieee" });
  expect(shown).toMatchObject({ kind: "style", id: "ieee" });

  await show(undefined);
  expect(shown).toEqual({ kind: "error" });
  await act(async () => { root.unmount(); });
});

it("marks the style read only for a print version this web does not know", async () => {
  let shown: ReturnType<typeof useSubmissionStyle> = null;
  const Probe = () => { shown = useSubmissionStyle("ogledni-rad", "ogledna-predaja"); return null; };
  for (const printVersion of [1, 2, 3, 4]) {
    read.mockResolvedValue({ kind: "ready", citationStyle: "apa", printVersion });
    const root = createRoot(document.createElement("div"));
    await act(async () => { root.render(h(Probe)); });
    expect(shown).toMatchObject({ kind: "style", id: "apa" });
    expect(Object.hasOwn(shown!, "newerPrint")).toBe(printVersion === 4);
    act(() => root.unmount());
  }
});
