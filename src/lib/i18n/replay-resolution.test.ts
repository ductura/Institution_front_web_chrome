import { expect, it } from "vitest";
import { messagesEn } from "./messages.en";
import { messagesHr } from "./messages.hr";

// Two independent profiles on the same computer can produce keep_local.
// The receipt distinguishes sessions but does not identify physical devices.
it.each([
  [messagesHr.replay, /sesij/i, /uređaj/i],
  [messagesEn.replay, /session/i, /device/i],
] as const)("describes the sessions without inferring a second device", (copy, session, device) => {
  for (const text of [copy.resolutionText, copy.resolutionNote]) {
    expect(text).toMatch(session);
    expect(text).not.toMatch(device);
  }
});
