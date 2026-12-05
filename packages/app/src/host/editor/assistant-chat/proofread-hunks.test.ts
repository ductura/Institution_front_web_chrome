import { describe, expect, it } from "vitest";

import { acceptedEdits, applyAccepted, countOf, decide, decideAll, editsOf, proofreadParts } from "./proofread-hunks";

const original = "Grad je imao velik broj stanovnika koji su radili u luci.";
const proposal = "Grad je imao golem broj stanovnika koji su radili u lukama.";

describe("proofreading changes", () => {
  it("splits the answer into separate changes with their place in the original", () => {
    const parts = proofreadParts(original, proposal)!;
    const edits = editsOf(parts);
    expect(edits.map((e) => [e.remove, e.insert])).toEqual([["velik", "golem"], ["luci.", "lukama."]]);
    for (const e of edits) expect(original.slice(e.from, e.to)).toBe(e.remove);
    expect(edits.map((e) => e.id)).toEqual([0, 1]);
  });

  it("gives back the original when nothing is accepted and the answer when everything is", () => {
    const parts = proofreadParts(original, proposal)!;
    expect(applyAccepted(original, parts, new Map())).toBe(original);
    expect(applyAccepted(original, parts, decideAll(parts, "accepted"))).toBe(proposal);
  });

  it("applies only the accepted change and counts the decisions", () => {
    const parts = proofreadParts(original, proposal)!;
    const [first, second] = editsOf(parts);
    const decisions = decide(decide(new Map(), second!, "accepted"), first!, "rejected");
    expect(applyAccepted(original, parts, decisions)).toBe("Grad je imao velik broj stanovnika koji su radili u lukama.");
    expect(countOf(parts, decisions)).toEqual({ total: 2, accepted: 1, rejected: 1 });
  });

  it("returns accepted changes last first", () => {
    const parts = proofreadParts(original, proposal)!;
    expect(acceptedEdits(parts, decideAll(parts, "accepted")).map((e) => e.id)).toEqual([1, 0]);
  });

  it("never accepts a change that touches a citation or footnote", () => {
    const text = "Kako navodi (Horvat, 2020) grad raste.";
    const answer = "Kako navode (Horvat, 2021) gradovi rastu.";
    const atom = { from: text.indexOf("("), to: text.indexOf(")") + 1 };
    const parts = proofreadParts(text, answer, [atom])!;
    const edits = editsOf(parts);
    const year = edits.find((e) => e.remove.includes("2020"))!;
    expect(year.atom).toBe(true);
    expect(edits.filter((e) => !e.atom).length).toBeGreaterThan(0);
    const all = decideAll(parts, "accepted");
    expect(all.has(year.id)).toBe(false);
    expect(decide(all, year, "accepted").has(year.id)).toBe(false);
    expect(applyAccepted(text, parts, all)).toContain("(Horvat, 2020)");
  });

  it("keeps changed words with only spaces between them as one change", () => {
    const parts = proofreadParts("Imao je velik broj ljudi.", "Imao je velikog broja ljudi.")!;
    expect(editsOf(parts).map((e) => [e.remove, e.insert])).toEqual([["velik broj", "velikog broja"]]);
    expect(parts[parts.length - 1]).toEqual({ kind: "same", text: " ljudi." });
  });

  it("takes a decision back when the same one is chosen again", () => {
    const parts = proofreadParts(original, proposal)!;
    const [first] = editsOf(parts);
    const once = decide(new Map(), first!, "accepted");
    expect(decide(once, first!, "accepted").has(first!.id)).toBe(false);
    expect(decide(once, first!, "rejected").get(first!.id)).toBe("rejected");
  });

  it("finds no change when the answer is the same text", () => {
    expect(editsOf(proofreadParts(original, original)!)).toEqual([]);
  });

  it("gives up on texts too long to compare", () => {
    const long = "riječ ".repeat(2000);
    expect(proofreadParts(long, `${long}x`)).toBeNull();
  });
});
