// @vitest-environment node
import { describe, expect, it } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { liveRejectedText } from "./LocalDocument";

describe("the note for a version the live view refuses", () => {
  it("is said in plain words, only for a writable sheet, and only while rejected", () => {
    expect(liveRejectedText("ready", true)).toBe(messagesHr.editor.liveRejected);
    expect(liveRejectedText("ready", false)).toBeNull();
    expect(liveRejectedText("blocked", true)).toBeNull();
    expect(liveRejectedText("loading", true)).toBeNull();
    expect(messagesHr.editor.liveRejected).toMatch(/spremljeno je na uređaju/i);
    expect(messagesHr.editor.liveRejected).not.toMatch(/poslužitelj|ruta|422/i);
  });
});
