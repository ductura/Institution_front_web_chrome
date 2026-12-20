// Invented work, block, conversation and teacher for the tests of "Isključeno iz izvještaja"; no real person or text.
import type { Exclusion } from "./model";
import type { ExclusionsPort } from "./port";

export const DOCUMENT = "demo-work-1";
export const BLOCK = "0f5c1c1e-3d2a-4b7e-8a41-2c9e6d7b5a10";
export const MESSAGE = "7d1e4b52-9a3c-4f6e-b0d8-5e2a1c3f4b69";

export const ACTIVE: Exclusion = {
  exclusionId: "11111111-2222-4333-8444-555555555555",
  target: { kind: "origin_segment", revision: 3, blockId: BLOCK, start: 10, end: 48 },
  reason: "assignment_template",
  text: "Odlomak je iz predloška zadatka.",
  excludedBy: { name: "Demo Nastavnik", role: "teacher" },
  excludedAt: "2026-12-18T10:00:00.000Z",
  restoration: null,
};

export const RESTORED: Exclusion = {
  ...ACTIVE,
  exclusionId: "66666666-7777-4888-8999-000000000000",
  target: { kind: "assistant_match", segmentRef: "seg-1", messageId: MESSAGE },
  reason: "quotation",
  text: "Citirani dio.",
  excludedBy: { name: null, role: "mentor" },
  restoration: { text: "Ipak nije citat.", restoredBy: { name: "Demo Nastavnik", role: "teacher" }, restoredAt: "2026-12-19T09:30:00.000Z" },
};

/** A port that records its calls and answers from the given values. */
export function fakePort(over: Partial<ExclusionsPort> = {}): { port: ExclusionsPort; calls: unknown[][] } {
  const calls: unknown[][] = [];
  const port: ExclusionsPort = {
    list: async (...a) => { calls.push(["list", ...a]); return { kind: "ready", exclusions: [ACTIVE, RESTORED] }; },
    candidates: async (...a) => { calls.push(["candidates", ...a]); return { kind: "ready", candidates: [
      { key: "o:3:" + BLOCK + ":10:48", label: "x", target: ACTIVE.target },
      { key: "o:3:" + BLOCK + ":60:90", label: "Zalijepljeno, odlomak 1, znakovi 61 do 90", target: { kind: "origin_segment", revision: 3, blockId: BLOCK, start: 60, end: 90 } },
    ] }; },
    exclude: async (...a) => { calls.push(["exclude", ...a]); return "ok"; },
    restore: async (...a) => { calls.push(["restore", ...a]); return "ok"; },
    ...over,
  };
  return { port, calls };
}

/** A port with no exclusion: the section draws nothing for a reader who cannot write. */
export const EMPTY_PORT: ExclusionsPort = {
  list: async () => ({ kind: "ready", exclusions: [] }),
  candidates: async () => ({ kind: "ready", candidates: [] }),
  exclude: async () => "ok",
  restore: async () => "ok",
};
