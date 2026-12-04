// @vitest-environment jsdom
// ED-CIJELI (C-52): the proof viewer's request reaches listeners and stops after unsubscribe.
import { describe, expect, it, vi } from "vitest";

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
});
