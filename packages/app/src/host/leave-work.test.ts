import { expect, it, vi } from "vitest";

import { holdLeaving, leaveWork } from "./leave-work";

it("with no open work the step goes at once; an open work may take it over", () => {
  const go = vi.fn();
  leaveWork(go);
  expect(go).toHaveBeenCalledTimes(1);
  const hold = vi.fn((_go: () => void, to?: string) => to !== "/ogledni-rad");
  const release = holdLeaving(hold);
  leaveWork(go, "/ogledni-popis");
  expect(go).toHaveBeenCalledTimes(1);
  leaveWork(go, "/ogledni-rad");
  expect(go).toHaveBeenCalledTimes(2);
  release();
  leaveWork(go, "/ogledni-popis");
  expect(go).toHaveBeenCalledTimes(3);
});

it("a work that closes late does not release the one opened after it", () => {
  const go = vi.fn();
  const first = holdLeaving(() => false);
  const second = holdLeaving(() => true);
  first();
  leaveWork(go);
  expect(go).not.toHaveBeenCalled();
  second();
});

it("a step let go later may leave through the host again without a second question", () => {
  const go = vi.fn();
  let later: (() => void) | undefined;
  const hold = vi.fn((step: () => void) => { later = step; return true; });
  const release = holdLeaving(hold);
  leaveWork(() => leaveWork(go, "/ogledni-popis"));
  expect(go).not.toHaveBeenCalled();
  later!();
  expect(go).toHaveBeenCalledOnce();
  expect(hold).toHaveBeenCalledOnce();
  release();
});
