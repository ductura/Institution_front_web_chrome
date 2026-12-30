// @vitest-environment jsdom
// ED-D-PRIHVATI: the accepted proofreading changes go into the work as one transaction marked as an assistant's
// text, only where the sent text still stands once and unchanged. Every sentence is invented.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { aiTransferOfTransaction, aiTransferText, createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

import { assistantChatHr } from "./messages.hr";
import { decidable, decideAll, proofreadParts } from "./proofread-hunks";
import { insertAccepted, locateSent, type AiTransferLink, type RecordTransfer } from "./proofread-insert";
import { QUICK_PROMPTS, withoutQuickPrompts } from "./quick-prompts";
import { ProofreadAnswer } from "./ProofreadAnswer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = assistantChatHr.proofread;
const SENT = "Grad je imao velik broj stanovnika koji su radili u luci.";
const ANSWER = "Grad je imao golem broj stanovnika koji su radili u lukama.";

const paragraphs = (...texts: string[]) => ({
  type: "doc",
  content: texts.map((text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] })),
});

function editorWith(...texts: string[]) {
  const editor = new Editor({ extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: paragraphs(...texts) });
  const seen: Transaction[] = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  return { editor, seen };
}

const RESPONSE = "00000000-0000-4000-8000-0000000000a1";
const LINK: AiTransferLink = { aiTransferId: "00000000-0000-4000-8000-0000000000b2", aiTransferSha256: "c".repeat(64) };
/** A server that records every transfer, and remembers what it was asked. */
const recorder = (answer: AiTransferLink | null = LINK) => {
  const calls: [string, string][] = [];
  const record: RecordTransfer = async (responseId, text) => { calls.push([responseId, text]); return answer; };
  return { calls, record };
};
const put = (editor: Editor, sent: string, answer: string, parts: Parameters<typeof insertAccepted>[4], decisions: Parameters<typeof insertAccepted>[5], record: RecordTransfer | null = null) =>
  insertAccepted(editor, sent, answer, RESPONSE, parts, decisions, record);

const texts = (editor: Editor) => {
  const out: string[] = [];
  editor.state.doc.forEach((n) => out.push(n.textContent));
  return out;
};

describe("accepted proofreading changes in the work", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  it("applies every accepted change in one transaction marked as an assistant's text", async () => {
    const { editor, seen } = editorWith("Uvod.", `Prije. ${SENT} Poslije.`);
    const parts = proofreadParts(SENT, ANSWER)!;
    expect((await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"))).outcome).toBe("inserted");
    expect(texts(editor)).toEqual(["Uvod.", `Prije. ${ANSWER} Poslije.`]);
    expect(seen).toHaveLength(1);
    expect(aiTransferOfTransaction(seen[0]!)).toBeNull();
    editor.destroy();
  });

  it("applies only the accepted changes", async () => {
    const { editor } = editorWith(SENT);
    const parts = proofreadParts(SENT, ANSWER)!;
    expect((await put(editor, SENT, ANSWER, parts, new Map([[1, "accepted"], [0, "rejected"]]))).outcome).toBe("inserted");
    expect(texts(editor)).toEqual(["Grad je imao velik broj stanovnika koji su radili u lukama."]);
    editor.destroy();
  });

  it("changes nothing when the sent text is gone, or there twice", async () => {
    const parts = proofreadParts(SENT, ANSWER)!;
    for (const doc of [["Drugi tekst."], [SENT, SENT]]) {
      const { editor, seen } = editorWith(...doc);
      expect((await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"))).outcome).toBe("changed");
      expect(seen).toHaveLength(0);
      editor.destroy();
    }
  });

  it("a question with a quick prompt: the instruction line is not a change, and the text goes back in", async () => {
    const question = `${SENT}\n${QUICK_PROMPTS.lekt![0]}`;
    const sent = withoutQuickPrompts(question);
    expect(sent).toBe(SENT);
    const parts = proofreadParts(sent, ANSWER)!;
    expect(decidable(parts).map((e) => [e.remove, e.insert])).toEqual([["velik", "golem"], ["luci.", "lukama."]]);
    const { editor } = editorWith(SENT);
    expect((await put(editor, sent, ANSWER, parts, decideAll(parts, "accepted"))).outcome).toBe("inserted");
    expect(texts(editor)).toEqual([ANSWER]);
    editor.destroy();
  });

  it("a line break from the answer goes in as a space, and none is added at the paragraph's edges", async () => {
    const sent = "Grad je imao velik broj stanovnika.";
    const parts = proofreadParts(sent, "Grad je imao\nvelik broj stanovnika.\n")!;
    expect(decidable(parts).map((e) => e.insert)).toEqual(["\n", "\n"]);
    const { editor, seen } = editorWith(sent);
    expect((await put(editor, sent, "Grad je imao\nvelik broj stanovnika.\n", parts, decideAll(parts, "accepted"))).outcome).toBe("nothing");
    expect(seen).toHaveLength(0);
    const joined = proofreadParts(sent, "Grad je imao\nvelik broj, stanovnika.")!;
    expect((await put(editor, sent, "Grad je imao\nvelik broj, stanovnika.", joined, decideAll(joined, "accepted"))).outcome).toBe("inserted");
    expect(texts(editor)).toEqual(["Grad je imao velik broj, stanovnika."]);
    // The canonical document: still one paragraph, and no line break inside its text.
    expect(editor.state.doc.childCount).toBe(1);
    expect(JSON.stringify(editor.getJSON())).not.toContain("\\n");
    editor.destroy();
  });

  it("finds the sent text only inside one paragraph", async () => {
    const { editor } = editorWith("Grad je imao", "velik broj.");
    expect(locateSent(editor.state.doc, "Grad je imao velik broj.")).toBeNull();
    expect(locateSent(editor.state.doc, "velik broj.")).toBe("Grad je imao".length + 2 + 1);
    editor.destroy();
  });

  it("the button inserts, then the answer says what went in and offers no more decisions", async () => {
    const { editor } = editorWith(SENT);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false, onInsert: (p, d) => put(editor, SENT, ANSWER, p, d) })));
    const go = host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!;
    expect(go.textContent).toBe(t.insert(0));
    expect(go.disabled).toBe(true);
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === t.acceptAll)!.click());
    expect(go.textContent).toBe(t.insert(2));
    await act(async () => go.click());
    expect(texts(editor)).toEqual([ANSWER]);
    expect(host.querySelector("[data-proofread-done]")?.textContent).toBe(t.inserted(2));
    expect(host.querySelectorAll("button")).toHaveLength(0);
    editor.destroy();
  });

  it("everything accepted: the server records the corrected text first, and one step inserts exactly that text with the link", async () => {
    const { editor, seen } = editorWith("Uvod.", `Prije. ${SENT} Poslije.`);
    const parts = proofreadParts(SENT, ANSWER)!;
    expect(decidable(parts).length).toBeGreaterThanOrEqual(2);
    const server = recorder();
    expect(await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"), server.record)).toEqual({ outcome: "inserted", count: 2 });
    expect(server.calls).toEqual([[RESPONSE, ANSWER]]);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.steps).toHaveLength(1);
    expect(aiTransferText(seen)).toBe(ANSWER);
    expect(aiTransferOfTransaction(seen[0]!)).toEqual(LINK);
    expect(texts(editor)).toEqual(["Uvod.", `Prije. ${ANSWER} Poslije.`]);
    editor.destroy();
  });

  it("an insert without a record goes in change by change and keeps the marks around the changes", async () => {
    const { editor } = editorWith("x");
    editor.commands.setContent({ type: "doc", content: [{ type: "paragraph", content: [
      { type: "text", text: "Grad je imao velik " },
      { type: "text", text: "broj", marks: [{ type: "bold" }] },
      { type: "text", text: " stanovnika koji su radili u luci." },
    ] }] });
    const parts = proofreadParts(SENT, ANSWER)!;
    expect((await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"))).outcome).toBe("inserted");
    expect(texts(editor)).toEqual([ANSWER]);
    const bold: string[] = [];
    editor.state.doc.descendants((n) => { if (n.isText && n.marks.some((m) => m.type.name === "bold")) bold.push(n.text!); });
    expect(bold).toEqual(["broj"]);
    editor.destroy();
  });

  it("the server does not record the transfer: nothing goes in", async () => {
    const { editor, seen } = editorWith(SENT);
    const parts = proofreadParts(SENT, ANSWER)!;
    expect(await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"), recorder(null).record)).toEqual({ outcome: "failed", count: 0 });
    expect(seen).toHaveLength(0);
    expect(texts(editor)).toEqual([SENT]);
    editor.destroy();
  });

  it("does not request a transfer or apply partial decisions to a read-only editor", async () => {
    const { editor, seen } = editorWith(SENT);
    editor.setEditable(false, false);
    const parts = proofreadParts(SENT, ANSWER)!;
    const server = recorder();
    expect((await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"), server.record)).outcome).toBe("failed");
    expect((await put(editor, SENT, ANSWER, parts, new Map([[0, "accepted"]]), server.record)).outcome).toBe("failed");
    expect(server.calls).toHaveLength(0);
    expect(seen).toHaveLength(0);
    editor.destroy();
  });

  it("does not apply the answer after the editor becomes read-only while waiting", async () => {
    const { editor, seen } = editorWith(SENT);
    const parts = proofreadParts(SENT, ANSWER)!;
    const record = async () => { editor.setEditable(false, false); return LINK; };
    expect((await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"), record)).outcome).toBe("failed");
    expect(seen).toHaveLength(0);
    expect(texts(editor)).toEqual([SENT]);
    editor.destroy();
  });

  it("the work changed while the server recorded: nothing goes in", async () => {
    const { editor, seen } = editorWith(SENT);
    const parts = proofreadParts(SENT, ANSWER)!;
    const record: RecordTransfer = async () => { editor.commands.setContent(paragraphs("Drugi tekst.")); seen.length = 0; return LINK; };
    expect((await put(editor, SENT, ANSWER, parts, decideAll(parts, "accepted"), record)).outcome).toBe("changed");
    expect(seen).toHaveLength(0);
    editor.destroy();
  });

  it("a partial insert, or a text not part of the answer, goes in without a record", async () => {
    const parts = proofreadParts(SENT, ANSWER)!;
    const partial = editorWith(SENT);
    const server = recorder();
    expect((await put(partial.editor, SENT, ANSWER, parts, new Map([[1, "accepted"], [0, "rejected"]]), server.record)).outcome).toBe("inserted");
    expect(aiTransferOfTransaction(partial.seen[0]!)).toBeNull();
    partial.editor.destroy();
    const sent = "Grad je imao velik broj stanovnika.";
    const answer = "Grad je imao\nvelik broj, stanovnika.";
    const joined = proofreadParts(sent, answer)!;
    const broken = editorWith(sent);
    expect((await put(broken.editor, sent, answer, joined, decideAll(joined, "accepted"), server.record)).outcome).toBe("inserted");
    expect(aiTransferOfTransaction(broken.seen[0]!)).toBeNull();
    broken.editor.destroy();
    expect(server.calls).toEqual([]);
  });

  it("says when the accepted changes leave the text as it is", async () => {
    const sent = "Grad je imao velik broj stanovnika.";
    const answer = "Grad je imao\nvelik broj stanovnika.\n";
    const { editor } = editorWith(sent);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(h(ProofreadAnswer, { sent, answer, readOnly: false, onInsert: (p, d) => put(editor, sent, answer, p, d) })));
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === t.acceptAll)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!.click());
    expect(host.querySelector("[data-proofread-nothing]")?.textContent).toBe(t.nothing);
    expect(texts(editor)).toEqual([sent]);
    editor.destroy();
  });

  it("says the text could not go in when the server does not record it", async () => {
    const { editor } = editorWith(SENT);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const record = recorder(null).record;
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false, onInsert: (p, d) => put(editor, SENT, ANSWER, p, d, record) })));
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === t.acceptAll)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.failed);
    expect(texts(editor)).toEqual([SENT]);
    editor.destroy();
  });

  it("says the text has changed and keeps the decisions", async () => {
    const { editor } = editorWith("Drugi tekst.");
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false, onInsert: (p, d) => put(editor, SENT, ANSWER, p, d) })));
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === t.acceptAll)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.changed);
    expect(texts(editor)).toEqual(["Drugi tekst."]);
    expect(host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!.textContent).toBe(t.insert(2));
    editor.destroy();
  });
});
