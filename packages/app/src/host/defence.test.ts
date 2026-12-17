import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import type { CommentThread, ThreadComment } from "@/client/comments";
import { defenceRound, evidenceOnly, evidencePosition, firstQuestion, nextMessage, verifiedTransfer, withEvidence } from "./defence";

function entry(role: "student" | "teacher", body: string | null, isOwn = role === "teacher"): ThreadComment {
  return { body, role, isOwn, id: "ignored", createdWindow: "", deletedWindow: body ? null : "deleted" };
}

function thread(...comments: ThreadComment[]): CommentThread {
  return {
    id: "ignored", number: 7, revision: 3, state: "open", comments,
    anchor: { nodeId: "p1" as NonNullable<CommentThread["anchor"]>["nodeId"], quote: "Tvrdnja", prefix: "", suffix: "", startHint: 0, endHint: 7 },
  };
}

const manuscript = [{ id: "p1", text: "Tvrdnja" }, { id: "p2", text: "Rezultat." }];
const prompt = firstQuestion + "Na čemu se temelji tvrdnja?";
const first = entry("teacher", prompt);
const answer = entry("student", withEvidence("Rezultat.", "Objašnjenje."));

describe("a defence in the work conversation", () => {
  it("recognises only my anchored question and never mistakes a student's words for a teacher action", () => {
    expect(defenceRound(thread(entry("teacher", "Redovni komentar.")))).toBeNull();
    expect(defenceRound(thread(entry("student", prompt)))).toBeNull();
    expect(defenceRound(thread(entry("teacher", prompt, false)))).toBeNull();
    expect(defenceRound({ ...thread(first), anchor: null })).toBeNull();
    expect(defenceRound(thread(first, entry("student", "Vježba obrane, zaključeno")))?.closed).toBe(false);
  });

  it("replaces a selected quote without dropping the drafted explanation", () => {
    const draft = withEvidence("Prvi.", "Objašnjenje.");
    expect(withEvidence("Drugi.", draft)).toBe(withEvidence("Drugi.", "Objašnjenje."));
    expect(evidenceOnly(withEvidence("Prvi.", ""))).toBe(true);
    expect(evidenceOnly(draft)).toBe(false);
  });

  it("preserves the paragraph and exact repeated occurrence across marks, whitespace and Unicode", () => {
    const schema = new Schema({ nodes: {
      doc: { content: "(paragraph | heading)+" }, paragraph: { content: "text*" }, heading: { content: "text*" }, text: {},
    } });
    const blocks = [
      schema.node("heading", null, schema.text("Nalaz")),
      schema.node("paragraph", null, schema.text("Isto.")),
      schema.node("paragraph"),
      schema.node("paragraph", null, schema.text("🌿 Isto. Isto.")),
    ];
    const doc = schema.node("doc", null, blocks);
    const start = blocks.slice(0, -1).reduce((sum, node) => sum + node.nodeSize, 1) + "🌿 Isto.".length;
    const position = evidencePosition(doc, start, start + " Isto.".length);
    expect(position).toEqual({ paragraph: 2, character: 9 });
    const draft = withEvidence(" Isto.", "Druga pojava.", position);
    expect(draft).toContain("Dokaz iz rada, odlomak 2, znak 9");
    expect(evidenceOnly(withEvidence("Isto.", "", position))).toBe(true);
    expect(withEvidence("Isto.", draft, { paragraph: 1, character: 1 })).toBe("Dokaz iz rada, odlomak 1, znak 1\n„Isto.”\n\nObrazloženje\nDruga pojava.");
    const reply = defenceRound(thread(first, entry("student", draft), entry("student", "Dopuna.")))!.turns[0]!.reply;
    expect(reply).toEqual({ quote: "Isto.", argument: "Druga pojava.\nDopuna.", position });
    expect(evidencePosition(doc, 1, 3)).toBeNull();
  });

  it("omits deleted answers and keeps plain replies separate from cited evidence", () => {
    const deleted = defenceRound(thread(first, entry("student", null)))!;
    expect(deleted.turns[0]?.reply).toBeUndefined();
    expect(nextMessage(deleted, "against", "Zašto?", "")).toBeNull();
    expect(defenceRound(thread(first, entry("student", "Odgovor.")))?.turns[0]?.reply).toEqual({ argument: "Odgovor.", quote: "" });
  });

  it("requires a different, verifiable passage and an explanation, while allowing a clarification or a stop", () => {
    const counter = entry("teacher", nextMessage(defenceRound(thread(first, answer))!, "against", "Zašto?", "", manuscript));
    for (const body of [
      "Običan odgovor.", withEvidence("Rezultat.", ""), withEvidence("   ", "Odgovor."),
      withEvidence("Nepostojeći tekst.", "Odgovor."), withEvidence("Tvrdnja", "Odgovor."),
      withEvidence("Tvr", "Odgovor.", { paragraph: 1, character: 1 }),
      withEvidence("Rezultat.", "Odgovor.", { paragraph: 1, character: 2 }),
    ]) {
      const student = entry("student", body);
      const initial = defenceRound(thread(first, student))!;
      const reverse = defenceRound(thread(first, answer, counter, student))!;
      expect(nextMessage(initial, "against", "Zašto?", "", manuscript)).toBeNull();
      expect(nextMessage(reverse, "close", "", "Hvala.", manuscript)).toBeNull();
      expect(nextMessage(reverse, "more", "Gdje je dokaz?", "", manuscript)).toContain("Gdje je dokaz?");
      expect(nextMessage(initial, "end", "", "", manuscript)).toContain("prekinuto");
    }
  });

  it("resolves Unicode offsets in nonempty paragraphs without falling back to a different occurrence", () => {
    const blocks = [{ id: "h", text: "Naslov", level: 2 }, ...manuscript, { id: "blank", text: " " },
      { id: "p3", text: "🌿 Rezultat. Rezultat." }];
    function canAdvance(character?: number) {
      const body = withEvidence("Rezultat.", "Objašnjenje.", character ? { paragraph: 3, character } : null);
      const round = defenceRound(thread(first, entry("student", body)))!;
      return nextMessage(round, "against", "Drugo stajalište?", "", blocks);
    }
    expect(canAdvance()).toBeNull();
    expect(canAdvance(14)).toBeNull();
    expect(canAdvance(13)).toContain("suprotni stav");
  });

  it("returns a transcript through the counterargument and requires an answer before closure", () => {
    const round = defenceRound(thread(first, answer))!;
    expect(round.turns[0]?.reply).toEqual({ quote: "Rezultat.", argument: "Objašnjenje." });
    expect(nextMessage(round, "close", "", "")).toBeNull();
    const counter = entry("teacher", nextMessage(round, "against", "Drugo stajalište?", "Dobro.", manuscript));
    expect(nextMessage(defenceRound(thread(first, answer, counter))!, "close", "", "")).toBeNull();
    const second = defenceRound(thread(first, answer, counter, answer))!;
    expect(second.turns[0]?.review).toBe("Dobro.");
    expect(second.turns[1]?.reverse).toBe(true);
    const final = entry("teacher", nextMessage(second, "close", "", "Hvala.", manuscript));
    const ended = defenceRound(thread(first, answer, counter, answer, final))!;
    expect(ended.closed).toBe("ended");
    expect(ended.turns[1]?.review).toBe("Hvala.");
    expect(nextMessage(ended, "more", "Ponovno?", "")).toBeNull();
  });
});

describe("applying a hint on another paragraph", () => {
  const manuscript = [{ id: "p1", text: "Tvrdnja. Ovdje." }, { id: "p2", text: "🌿 Ovdje." }];
  const topic = { block: "p1", quote: "Tvrdnja", start: 0 };
  const transfer = (paragraph: number, character: number, argument = "Primjena.") => ({
    ...topic, replies: [{ role: "student", body: withEvidence("Ovdje.", argument, { paragraph, character }) }],
  });

  it("uses a positioned quote in a different current paragraph and checks it again after an edit", () => {
    expect(verifiedTransfer(transfer(2, 3), manuscript)).toBe(true);
    expect(verifiedTransfer(transfer(1, 10), manuscript)).toBe(false);
    expect(verifiedTransfer(transfer(2, 4), manuscript)).toBe(false);
    expect(verifiedTransfer(transfer(2, 3), [manuscript[0]!, { id: "p2", text: "Ovdje." }])).toBe(false);
    expect(verifiedTransfer(transfer(2, 3), [{ id: "p1", text: "Drugo." }, manuscript[1]!])).toBe(false);
  });

  it("never approves a hint request, an unexplained quote or a previous attempt", () => {
    expect(verifiedTransfer(transfer(2, 3, ""), manuscript)).toBe(false);
    expect(verifiedTransfer({ ...topic, replies: [{ role: "student", body: "Molim sljedeći trag." }] }, manuscript)).toBe(false);
    expect(verifiedTransfer({ ...topic, replies: [...transfer(2, 3).replies, { role: "teacher", body: "Dopuni." }] }, manuscript)).toBe(false);
  });
});
