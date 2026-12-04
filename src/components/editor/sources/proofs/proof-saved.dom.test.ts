// @vitest-environment jsdom
// Codex review of WEB#1424 at 1724e833: a proof saved while writing is told to the marks in the text.
import { describe, expect, it } from "vitest";

import { announceProofSaved, onProofSaved } from "./proof-saved";

describe("proof saved", () => {
  it("tells each listener the source's id until it unsubscribes", () => {
    const heard: string[] = [];
    const stop = onProofSaved((id) => heard.push(id));
    announceProofSaved("izmisljeni-izvor-1");
    stop();
    announceProofSaved("izmisljeni-izvor-2");
    expect(heard).toEqual(["izmisljeni-izvor-1"]);
  });
});
