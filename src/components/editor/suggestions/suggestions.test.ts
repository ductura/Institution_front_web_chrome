import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { Schema } from "@tiptap/pm/model";
import { EditorState } from "@tiptap/pm/state";

import { createTextAnchor } from "../../../../packages/editor-core/src/document/collaboration";
import { NODE_ID_ATTRIBUTE } from "@/editor";

import { acceptanceTransaction, planAcceptance, SUGGESTION_ACCEPT_META } from "./accept";
import { SuggestionCard, decisionsFor } from "./SuggestionCard";
import { createSuggestion, decideSuggestion, listSuggestions, type Reply, type Transport } from "./suggestion-api";
import { reasonToSend, suggestionsFromList, SUGGESTION_SOURCE } from "./suggestion";

const ID = "11111111-1111-4111-8111-111111111111";
const NODE = "22222222-2222-4222-8222-222222222222";
const TEXT = "Prvi rezultati su jasni.";
const anchor = createTextAnchor({ nodeId: NODE as never, nodeText: TEXT, start: 0, end: 14 });
const row = (over: Record<string, unknown> = {}) => ({
  id: ID, state: "pending", row_seq: 1, anchor, replacement: "Rezultati", is_own: false, opened_window: "2026-11-16T10:00:00Z", ...over,
});
const probe = (reply: Reply, seen: { path?: string; body?: unknown } = {}): Transport => async (path, body) => {
  seen.path = path; seen.body = body; return reply;
};

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: { content: "inline*", group: "block", attrs: { [NODE_ID_ATTRIBUTE]: { default: null } } },
    text: { group: "inline" },
    cite: { group: "inline", inline: true, atom: true },
    codeBlock: { content: "text*", group: "block", attrs: { [NODE_ID_ATTRIBUTE]: { default: null } } },
    hardBreak: { group: "inline", inline: true, leafText: () => "\n" },
  },
  marks: { bold: {}, italic: {} },
});
const docOf = (text: string) => schema.node("doc", null, [schema.node("paragraph", { [NODE_ID_ATTRIBUTE]: NODE }, schema.text(text))]);

describe("suggestionsFromList", () => {
  it("reads rows of exactly the documented shape", () => {
    const list = suggestionsFromList({ suggestions: [row()] });
    expect(list?.[0]).toMatchObject({ id: ID, number: 1, state: "pending", replacement: "Rezultati" });
  });
  it("rejects the whole body for an unknown field, state, duplicate, missing or too long replacement", () => {
    expect(suggestionsFromList({ suggestions: [row({ extra: 1 })] })).toBeNull();
    expect(suggestionsFromList({ suggestions: [row({ state: "done" })] })).toBeNull();
    expect(suggestionsFromList({ suggestions: [row(), row()] })).toBeNull();
    expect(suggestionsFromList({ suggestions: [row({ replacement: undefined })] })).toBeNull();
    expect(suggestionsFromList({ suggestions: [row({ replacement: "x".repeat(2001) })] })).toBeNull();
    expect(suggestionsFromList({ suggestions: [row({ replacement: "" })] })?.[0]?.replacement).toBe("");
    expect(suggestionsFromList({})).toBeNull();
  });
});

describe("the reason of a rejection (E27)", () => {
  it("is read only on a rejected suggestion, one to 300 characters and not blank", () => {
    const rejected = (reason: unknown) => suggestionsFromList({ suggestions: [row({ state: "rejected", reject_reason: reason })] });
    expect(rejected("Izraz je iz izvora.")?.[0]?.rejectReason).toBe("Izraz je iz izvora.");
    expect(rejected("😀".repeat(300))?.[0]?.rejectReason).toHaveLength(600);
    for (const bad of ["", "   ", "x".repeat(301), 5, null]) expect(rejected(bad)).toBeNull();
    expect(suggestionsFromList({ suggestions: [row({ reject_reason: "x" })] })).toBeNull();
  });
  it("is sent as one trimmed line, or not at all", () => {
    expect(reasonToSend("  iz\nizvora \t ")).toBe("iz izvora");
    expect(reasonToSend(" \n ")).toBeUndefined();
  });
});

describe("suggestion api", () => {
  it("lists through the transport and treats a bad body as unavailable", async () => {
    const seen: { path?: string } = {};
    const ok = await listSuggestions(probe({ status: 200, body: { suggestions: [row()] } }, seen), "d1");
    expect(ok.kind).toBe("ok");
    expect(seen.path).toBe("suggestions/list");
    expect(await listSuggestions(probe({ status: 200, body: { suggestions: [{}] } }), "d1")).toEqual({ kind: "unavailable" });
    expect(await listSuggestions(probe(null), "d1")).toEqual({ kind: "unavailable" });
    expect(await listSuggestions(probe({ status: 401, body: null }), "d1")).toEqual({ kind: "signedOut" });
  });
  it("sends only the id and the counter of a decision and maps the answers", async () => {
    const seen: { body?: unknown } = {};
    expect(await decideSuggestion(probe({ status: 200, body: {} }, seen), { id: ID, rowSeq: 3 }, "withdraw")).toBe("ok");
    expect(seen.body).toEqual({ suggestion_id: ID, expected_seq: 3 });
    expect(await decideSuggestion(probe({ status: 409, body: {} }), { id: ID, rowSeq: 3 }, "accept")).toBe("conflict");
    expect(await decideSuggestion(probe({ status: 403, body: {} }), { id: ID, rowSeq: 3 }, "reject")).toBe("forbidden");
    expect(await decideSuggestion(probe(null), { id: ID, rowSeq: 3 }, "reject")).toBe("unavailable");
  });
  it("creates a suggestion with the anchor and the replacement only", async () => {
    const seen: { body?: unknown } = {};
    expect(await createSuggestion(probe({ status: 201, body: {} }, seen), "d1", anchor, "Rezultati")).toBe("ok");
    expect(Object.keys(seen.body as object).sort()).toEqual(["anchor", "document_id", "replacement"]);
  });
});

describe("acceptance", () => {
  it("keeps the first removed character's marks at a mark boundary, independently of the selection", () => {
    const doc = schema.node("doc", null, [schema.node("paragraph", { [NODE_ID_ATTRIBUTE]: NODE }, [
      schema.text("Uvod. "), schema.text("Prvi rezultati", [schema.marks.bold!.create()]), schema.text(" su jasni."),
    ])]);
    const s = suggestionsFromList({ suggestions: [row()] })![0]!;
    const state = EditorState.create({ doc });
    const tr = acceptanceTransaction(state, planAcceptance(doc, s)!, s.id);
    expect(tr.doc.textContent).toBe("Uvod. Rezultati su jasni.");
    expect(tr.doc.nodeAt(7)?.marks.map((mark) => mark.type.name)).toEqual(["bold"]);
    expect(tr.doc.nodeAt(1)?.marks).toEqual([]);
    const removed = acceptanceTransaction(state, { ...planAcceptance(doc, s)!, insert: "" }, s.id);
    expect(removed.doc.textContent).toBe("Uvod.  su jasni.");
    expect(removed.getMeta(SUGGESTION_ACCEPT_META)).toEqual({ suggestionId: ID, source: SUGGESTION_SOURCE });
  });
  it("replaces the anchored text only, as a student's change marked with the suggestion source", () => {
    const doc = docOf(TEXT);
    const s = suggestionsFromList({ suggestions: [row()] })![0]!;
    const plan = planAcceptance(doc, s)!;
    expect(plan).toEqual({ from: 1, to: 15, insert: "Rezultati" });
    const state = EditorState.create({ doc });
    const tr = acceptanceTransaction(state, plan, s.id);
    expect(tr.doc.textContent).toBe("Rezultati su jasni.");
    expect(tr.getMeta(SUGGESTION_ACCEPT_META)).toEqual({ suggestionId: ID, source: SUGGESTION_SOURCE });
    expect(state.doc.textContent).toBe(TEXT);
  });
  it("gives no change when the text moved away or the paragraph is gone", () => {
    const s = suggestionsFromList({ suggestions: [row()] })![0]!;
    expect(planAcceptance(docOf("Potpuno drugi tekst."), s)).toBeNull();
    expect(planAcceptance(docOf(`Uvod. ${TEXT}`), s)).toMatchObject({ from: 7, to: 21 });
    expect(planAcceptance(schema.node("doc", null, [schema.node("paragraph", { [NODE_ID_ATTRIBUTE]: "other" }, schema.text(TEXT))]), s)).toBeNull();
  });
});

describe("acceptance across an inline atom", () => {
  const s = suggestionsFromList({ suggestions: [row()] })![0]!;
  const para = (...c: ReturnType<typeof schema.text>[]) =>
    schema.node("doc", null, [schema.node("paragraph", { [NODE_ID_ATTRIBUTE]: NODE }, c)]);
  it("maps the offsets past an atom before the quote", () => {
    const doc = para(schema.text("Uvod "), schema.node("cite") as never, schema.text(TEXT));
    const plan = planAcceptance(doc, s)!;
    expect(doc.textBetween(plan.from, plan.to)).toBe("Prvi rezultati");
  });
  it("accepts behind a line break, which the anchor's context counts as one character", () => {
    const whole = "Prvi redak\ndrugi redak ovdje";
    const behind = createTextAnchor({ nodeId: NODE as never, nodeText: whole, start: 11, end: 16 });
    const doc = para(schema.text("Prvi redak"), schema.node("hardBreak") as never, schema.text("drugi redak ovdje"));
    const plan = planAcceptance(doc, { anchor: behind, replacement: "treći" })!;
    expect(doc.textBetween(plan.from, plan.to)).toBe("drugi");
    const across = createTextAnchor({ nodeId: NODE as never, nodeText: whole, start: 5, end: 16 });
    expect(planAcceptance(doc, { anchor: across, replacement: "red" })).toBeNull();
  });
  it("accepts a quote over several lines of a code block, where \\n is text", () => {
    const code = "x = 1\ny = 2\nz = 3";
    const lines = createTextAnchor({ nodeId: NODE as never, nodeText: code, start: 0, end: 11 });
    const doc = schema.node("doc", null, [schema.node("codeBlock", { [NODE_ID_ATTRIBUTE]: NODE }, schema.text(code))]);
    expect(planAcceptance(doc, { anchor: lines, replacement: "x = 9" })).toEqual({ from: 1, to: 12, insert: "x = 9" });
  });
  it("refuses a quote that an atom splits", () => {
    const doc = para(schema.text("Prvi "), schema.node("cite") as never, schema.text("rezultati su jasni."));
    expect(planAcceptance(doc, s)).toBeNull();
  });
});

describe("SuggestionCard", () => {
  const s = suggestionsFromList({ suggestions: [row()] })![0]!;
  const html = (viewer: "student" | "teacher", over = {}) =>
    renderToStaticMarkup(createElement(SuggestionCard, { suggestion: { ...s, ...over } as typeof s, viewer, onDecide: async () => "ok" as const }));
  it("offers accept and reject to the student, withdraw to the teacher, while pending", () => {
    expect(html("student")).toContain("Prihvati");
    expect(html("student")).toContain("Odbij");
    expect(html("student")).not.toContain("Povuci");
    expect(html("teacher")).toContain("Povuci prijedlog");
    expect(html("teacher")).not.toContain("Prihvati");
  });
  it("offers nothing once decided, and says the text was not changed on withdrawal", () => {
    for (const state of ["withdrawn", "accepted", "rejected"] as const) expect(decisionsFor("student", { state })).toEqual([]);
    expect(html("teacher", { state: "withdrawn" })).toContain("Tekst rada nije promijenjen");
    expect(html("teacher", { state: "accepted" })).toContain("prihvaćen prijedlog mentora");
  });
  it("renders text as text, never as HTML", () => {
    expect(html("student", { replacement: "<b>x</b>" })).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

describe("acceptance requires the stored context, not just a remaining quote", () => {
  const first = "Mali vrt bio je jedina zelena površina u susjedstvu. ";
  const second = "Veliki vrt ima staklenik.";
  const proposal = (nodeText: string) => {
    const start = nodeText.indexOf("vrt");
    return { anchor: createTextAnchor({ nodeId: NODE as never, nodeText, start, end: start + 3 }), replacement: "park" };
  };

  it("does not retarget an edit to another sentence, even at the same offset or before the same full stop", () => {
    const duplicate = schema.node("doc", null, [docOf(first).firstChild!, docOf(second).firstChild!]);
    expect(planAcceptance(duplicate, proposal(first))).toBeNull();
    expect(planAcceptance(duplicate, proposal(second))).toBeNull();
    expect(planAcceptance(docOf(second), proposal(first + second))).toBeNull();
    expect(planAcceptance(docOf("Žuti vrt."), proposal("Mali vrt."))).toBeNull();
    expect(planAcceptance(docOf("Veliki vrt."), proposal("Mali vrt."))).toBeNull();
    expect(planAcceptance(docOf("Veliki vrt."), proposal("vrt."))).toBeNull();
    expect(planAcceptance(docOf("Veliki vrt"), proposal("vrt"))).toBeNull();
    expect(planAcceptance(docOf("Mali vrt cvjeta."), proposal("Mali vrt raste."))).toBeNull();
  });

  it("keeps a unique shifted quote and a reordered paragraph when all recorded context survives", () => {
    const body = "🌻 " + first + second;
    const doc = schema.node("doc", null, [
      schema.node("paragraph", { [NODE_ID_ATTRIBUTE]: "other" }, schema.text(second)),
      docOf(body).firstChild!,
    ]);
    const s = proposal(first + second);
    const plan = planAcceptance(doc, s)!;
    const tr = acceptanceTransaction(EditorState.create({ doc }), plan, ID);
    expect(tr.doc.firstChild!.textContent).toBe(second);
    expect(tr.doc.lastChild!.textContent).toBe(body.replace("vrt", "park"));
    expect(doc.lastChild!.textContent).toBe(body);
    expect(planAcceptance(docOf("vrt"), proposal("vrt"))).toEqual({ from: 1, to: 4, insert: "park" });
  });
});
