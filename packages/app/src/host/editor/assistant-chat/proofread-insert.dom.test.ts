// @vitest-environment jsdom
// ED-D-PRIHVATI: the accepted proofreading changes go into the work as one transaction marked as an assistant's
// text, only where the sent text still stands once and unchanged. Every sentence is invented.
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { AI_TRANSFER_META, createEditorExtensionsV4 } from "@/editor";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";

import { assistantChatHr } from "./messages.hr";
import { decidable, decideAll, proofreadParts } from "./proofread-hunks";
import { insertAccepted, locateSent } from "./proofread-insert";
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

const texts = (editor: Editor) => {
  const out: string[] = [];
  editor.state.doc.forEach((n) => out.push(n.textContent));
  return out;
};

describe("accepted proofreading changes in the work", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  it("applies every accepted change in one transaction marked as an assistant's text", () => {
    const { editor, seen } = editorWith("Uvod.", `Prije. ${SENT} Poslije.`);
    const parts = proofreadParts(SENT, ANSWER)!;
    expect(insertAccepted(editor, SENT, parts, decideAll(parts, "accepted"))).toBe("inserted");
    expect(texts(editor)).toEqual(["Uvod.", `Prije. ${ANSWER} Poslije.`]);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.getMeta(AI_TRANSFER_META)).toBeNull();
    editor.destroy();
  });

  it("applies only the accepted changes", () => {
    const { editor } = editorWith(SENT);
    const parts = proofreadParts(SENT, ANSWER)!;
    expect(insertAccepted(editor, SENT, parts, new Map([[1, "accepted"], [0, "rejected"]]))).toBe("inserted");
    expect(texts(editor)).toEqual(["Grad je imao velik broj stanovnika koji su radili u lukama."]);
    editor.destroy();
  });

  it("changes nothing when the sent text is gone, or there twice", () => {
    const parts = proofreadParts(SENT, ANSWER)!;
    for (const doc of [["Drugi tekst."], [SENT, SENT]]) {
      const { editor, seen } = editorWith(...doc);
      expect(insertAccepted(editor, SENT, parts, decideAll(parts, "accepted"))).toBe("changed");
      expect(seen).toHaveLength(0);
      editor.destroy();
    }
  });

  it("a question with a quick prompt: the instruction line is not a change, and the text goes back in", () => {
    const question = `${SENT}\n${QUICK_PROMPTS.lekt![0]}`;
    const sent = withoutQuickPrompts(question);
    expect(sent).toBe(SENT);
    const parts = proofreadParts(sent, ANSWER)!;
    expect(decidable(parts).map((e) => [e.remove, e.insert])).toEqual([["velik", "golem"], ["luci.", "lukama."]]);
    const { editor } = editorWith(SENT);
    expect(insertAccepted(editor, sent, parts, decideAll(parts, "accepted"))).toBe("inserted");
    expect(texts(editor)).toEqual([ANSWER]);
    editor.destroy();
  });

  it("a line break from the answer goes in as a space, and none is added at the paragraph's edges", () => {
    const sent = "Grad je imao velik broj stanovnika.";
    const parts = proofreadParts(sent, "Grad je imao\nvelik broj stanovnika.\n")!;
    expect(decidable(parts).map((e) => e.insert)).toEqual(["\n", "\n"]);
    const { editor, seen } = editorWith(sent);
    expect(insertAccepted(editor, sent, parts, decideAll(parts, "accepted"))).toBe("nothing");
    expect(seen).toHaveLength(0);
    const joined = proofreadParts(sent, "Grad je imao\nvelik broj, stanovnika.")!;
    expect(insertAccepted(editor, sent, joined, decideAll(joined, "accepted"))).toBe("inserted");
    expect(texts(editor)).toEqual(["Grad je imao velik broj, stanovnika."]);
    // The canonical document: still one paragraph, and no line break inside its text.
    expect(editor.state.doc.childCount).toBe(1);
    expect(JSON.stringify(editor.getJSON())).not.toContain("\\n");
    editor.destroy();
  });

  it("finds the sent text only inside one paragraph", () => {
    const { editor } = editorWith("Grad je imao", "velik broj.");
    expect(locateSent(editor.state.doc, "Grad je imao velik broj.")).toBeNull();
    expect(locateSent(editor.state.doc, "velik broj.")).toBe("Grad je imao".length + 2 + 1);
    editor.destroy();
  });

  it("the button inserts, then the answer says what went in and offers no more decisions", () => {
    const { editor } = editorWith(SENT);
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false, onInsert: (p, d) => insertAccepted(editor, SENT, p, d) })));
    const go = host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!;
    expect(go.textContent).toBe(t.insert(0));
    expect(go.disabled).toBe(true);
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === t.acceptAll)!.click());
    expect(go.textContent).toBe(t.insert(2));
    act(() => go.click());
    expect(texts(editor)).toEqual([ANSWER]);
    expect(host.querySelector("[data-proofread-done]")?.textContent).toBe(t.inserted(2));
    expect(host.querySelectorAll("button")).toHaveLength(0);
    editor.destroy();
  });

  it("says the text has changed and keeps the decisions", () => {
    const { editor } = editorWith("Drugi tekst.");
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(h(ProofreadAnswer, { sent: SENT, answer: ANSWER, readOnly: false, onInsert: (p, d) => insertAccepted(editor, SENT, p, d) })));
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === t.acceptAll)!.click());
    act(() => host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.changed);
    expect(texts(editor)).toEqual(["Drugi tekst."]);
    expect(host.querySelector<HTMLButtonElement>("[data-proofread-insert]")!.textContent).toBe(t.insert(2));
    editor.destroy();
  });
});
