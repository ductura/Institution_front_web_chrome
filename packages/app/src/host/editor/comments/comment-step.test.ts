import { describe, expect, it } from "vitest";

import { COMMENT_STEP_EVENT, STEP_WAIT_MS, requestCommentStep, stepOf, takeCommentStep } from "./comment-step";

describe("ED-CIJELI comment step request", () => {
  it("dispatches the direction and keeps the request for a card that mounts later", () => {
    const target = new EventTarget();
    const seen: Array<1 | -1 | null> = [];
    target.addEventListener(COMMENT_STEP_EVENT, (event) => seen.push(stepOf(event)));
    requestCommentStep(1, target, 1000);
    requestCommentStep(-1, target, 1000);
    expect(seen).toEqual([1, -1]);
    expect(takeCommentStep(1000)).toBe(-1);
    expect(takeCommentStep(1000)).toBeNull();
  });

  it("drops a request that waited too long and ignores a bad direction", () => {
    requestCommentStep(1, new EventTarget(), 0);
    expect(takeCommentStep(STEP_WAIT_MS + 1)).toBeNull();
    expect(stepOf(new CustomEvent(COMMENT_STEP_EVENT, { detail: 2 }))).toBeNull();
  });
});
