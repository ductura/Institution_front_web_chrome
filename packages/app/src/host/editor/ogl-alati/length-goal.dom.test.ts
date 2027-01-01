// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import type { RulesRead } from "../format-check/format-rules-port";
import { LengthGoalLine } from "./LengthGoalLine";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function shown(result: RulesRead) {
  const host = document.createElement("div");
  const root = createRoot(host);
  const read = () => Promise.resolve(result);
  await act(async () => { root.render(createElement(LengthGoalLine, { assignmentId: "a", chars: 3600, read })); });
  const text = host.textContent ?? "";
  await act(async () => root.unmount());
  return text;
}

const ready = (rules: readonly unknown[]) => ({ kind: "ready", rules: {}, faculty: { rules } }) as unknown as RulesRead;

describe("ED-NOV-03 length goal line", () => {
  it("shows cards when the faculty rule is in cards", async () => {
    const text = await shown(ready([{ ruleId: "p--word-count", value: { min: 40, unit: "kartica" }, status: "verified" }]));
    expect(text).toContain("razmacima): 2.");
    expect(text).toContain("najmanje 40");
  });

  it("tells a failed read, an expired sign-in and no rule apart", async () => {
    expect(await shown({ kind: "unavailable" })).toContain("nije moguće učitati");
    expect(await shown({ kind: "signIn" })).toContain("Prijavite se ponovno");
    expect(await shown({ kind: "notFound" })).toBe("");
    expect(await shown(ready([]))).toBe("");
  });
});
