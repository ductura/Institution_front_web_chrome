// @vitest-environment jsdom
// ED-CIJELI (C-52): the proof viewer's request reaches listeners and stops after unsubscribe.
import { describe, expect, it, vi } from "vitest";

import { onRevealSection } from "@/components/editor/layout-prefs/reveal-section";
import { onNoteFromProof, requestNoteFromProof } from "@/components/editor/sources/proofs/note-from-proof";

describe("note from proof", () => {
  it("delivers source, page and note, and stops after unsubscribe", () => {
    const seen = vi.fn();
    const off = onNoteFromProof(seen);
    requestNoteFromProof({ sourceId: "s1", page: "12", note: "vazno" });
    expect(seen).toHaveBeenCalledWith({ sourceId: "s1", page: "12", note: "vazno" });
    off();
    requestNoteFromProof({ sourceId: "s2", page: "1", note: "" });
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it("passes the optional quote along with the page and note", () => {
    const seen = vi.fn();
    const off = onNoteFromProof(seen);
    requestNoteFromProof({ sourceId: "s5", page: "3", note: "bilješka", quote: "Izmišljena rečenica." });
    expect(seen).toHaveBeenCalledWith({ sourceId: "s5", page: "3", note: "bilješka", quote: "Izmišljena rečenica." });
    off();
  });

  it("keeps a request nobody heard, asks the panel to show the section, and hands it to the notebook that appears later", () => {
    onNoteFromProof(() => undefined)(); // drop what the test before left waiting
    const reveal = vi.fn();
    const stop = onRevealSection(reveal);
    requestNoteFromProof({ sourceId: "s3", page: "7", note: "kasnije" });
    expect(reveal).toHaveBeenCalledWith("stash");
    const seen = vi.fn();
    const off = onNoteFromProof(seen);
    expect(seen).toHaveBeenCalledWith({ sourceId: "s3", page: "7", note: "kasnije" });
    off();
    const again = vi.fn();
    onNoteFromProof(again)();
    expect(again).not.toHaveBeenCalled();
    stop();
  });

  it("drops a request that waited too long", () => {
    vi.useFakeTimers();
    requestNoteFromProof({ sourceId: "s4", page: "", note: "staro" });
    vi.advanceTimersByTime(6000);
    const seen = vi.fn();
    onNoteFromProof(seen)();
    expect(seen).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});
