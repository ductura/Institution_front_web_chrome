// @vitest-environment jsdom
// D-332: an opened round is drawn in the style it was submitted in; a failed style says so and keeps the text.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4";
import type { SubmissionStyle } from "../../shared/submission-styles";
import { submissionsMessages } from "../submissions/messages.hr";

const reads = vi.hoisted(() => ({ rounds: vi.fn(), round: vi.fn(), style: vi.fn(), signIn: vi.fn() }));
vi.mock("./submission-rounds", async (original) => ({ ...(await original<object>()), readRounds: reads.rounds, readRound: reads.round }));
vi.mock("../../shared/submission-styles", () => ({ readTeacherSubmissionStyle: reads.style }));
vi.mock("@/client/api", async (original) => ({ ...(await original<object>()), goToSignIn: reads.signIn }));

import { SubmissionRounds } from "./SubmissionRounds";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialogs.
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
function cited(): string {
  const out = tiptapToCanonicalV4({ type: "doc", attrs: { sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Alfa", given: "Ana" }], year: 2020, title: "Ogledni naslov", place: "Ogledni grad", publisher: "Ogledni nakladnik" }], cover: null }, content: [
    { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
      { type: "text", text: "Ogledni tekst " }, { type: "citation", attrs: { sourceId: SOURCE, locator: "3" } }] }] });
  if (!out.ok) throw new Error("fixture does not project");
  return JSON.stringify(out.doc);
}
const round = (attempt: number) => ({ submissionId: `izmisljena-predaja-${attempt}`, attempt, revision: attempt + 5,
  at: "2026-03-01T10:00:00.000Z", afterDeadline: false, readable: true });

let root: Root | undefined;
beforeEach(() => {
  for (const read of Object.values(reads)) read.mockReset();
  reads.rounds.mockResolvedValue({ kind: "ready", data: [round(2), round(1)] });
  reads.round.mockResolvedValue({ kind: "ready", data: cited() });
});
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

async function open(attempt: number, style: SubmissionStyle): Promise<string> {
  reads.style.mockResolvedValue(style);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(createElement(SubmissionRounds, { documentId: "izmisljeni-rad", assignmentId: "izmisljeni-zadatak", close: () => {}, back: () => {} })));
  const row = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(`Predaja ${attempt}`))!;
  await act(async () => row.click());
  return document.body.textContent ?? "";
}

describe("style of an opened round", () => {
  it("asks for the style of the opened round by its submissionId", async () => {
    await open(1, { kind: "ready", citationStyle: "apa" });
    expect(reads.style).toHaveBeenCalledTimes(1);
    expect(reads.style.mock.calls[0]!.slice(1)).toEqual(["izmisljeni-rad", "izmisljena-predaja-1"]);
  });

  it("draws the citations in that style, without a notice", async () => {
    const apa = await open(2, { kind: "ready", citationStyle: "apa" });
    act(() => root?.unmount()); document.body.innerHTML = "";
    const fpzg = await open(2, { kind: "ready", citationStyle: "fpzg" });
    expect(apa).toContain("Ogledni tekst");
    expect(apa).toContain("(Alfa, 2020, str. 3)");
    expect(fpzg).toContain("(Alfa, 2020: 3)");
    expect(apa + fpzg).not.toContain(submissionsMessages.styleFailed);
  });

  it("shows the text in the default style and says so when the style is not known", async () => {
    for (const style of [{ kind: "failed" }, { kind: "ready", citationStyle: "nepoznat-stil" }] as const) {
      const shown = await open(2, style);
      expect(shown).toContain("(Alfa, 2020: 3)");
      expect(shown).toContain(submissionsMessages.styleFailed);
      act(() => root?.unmount()); document.body.innerHTML = "";
    }
  });

  it("asks by the label of a round while names are hidden, and draws that style without a time", async () => {
    const label = "00000000-0000-4000-8000-0000000000f1";
    reads.rounds.mockResolvedValue({ kind: "ready", data: [{ ...round(1), submissionId: label, at: null, afterDeadline: null }] });
    const shown = await open(1, { kind: "ready", citationStyle: "apa" });
    expect(reads.style.mock.calls.map((call) => call.slice(1))).toEqual([["izmisljeni-rad", label]]);
    expect(shown).toContain("(Alfa, 2020, str. 3)");
    expect(shown).toContain(HIDDEN_TIME);
    expect(shown).not.toContain(submissionsMessages.styleFailed);
  });

  it("sends a signed-out teacher to sign in", async () => {
    await open(2, { kind: "signedOut" });
    expect(reads.signIn).toHaveBeenCalledTimes(1);
  });
});
