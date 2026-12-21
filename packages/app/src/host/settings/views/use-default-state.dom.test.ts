// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import { offeredOr, useDefaultedState } from "./use-default-state";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let unmount: (() => void) | null = null;
afterEach(() => { unmount?.(); unmount = null; });

type Seen = { value: string; set: (next: string) => void };
async function mount(seen: Seen[], fallback: string) {
  function Probe({ fallback }: { fallback: string }) {
    const [value, set] = useDefaultedState<string>("probe:sort", fallback);
    seen.push({ value, set });
    return null;
  }
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(h(Probe, { fallback })));
  unmount = () => act(() => root.unmount());
  return (next: string) => act(async () => root.render(h(Probe, { fallback: next })));
}

it("follows the default while the person has not touched the control, then keeps their own choice", async () => {
  const seen: Seen[] = [];
  const rerender = await mount(seen, "rok");
  expect(seen.at(-1)!.value).toBe("rok");
  await rerender("naziv"); // the server's value arrived after the first frame
  expect(seen.at(-1)!.value).toBe("naziv");
  await act(async () => seen.at(-1)!.set("rok"));
  await rerender("naziv");
  expect(seen.at(-1)!.value).toBe("rok");
});

it("shows the first option when the saved choice is not offered on the page", () => {
  expect(offeredOr("izmjena", ["rok", "naziv"], "rok")).toBe("rok");
  expect(offeredOr("naziv", ["rok", "naziv"], "rok")).toBe("naziv");
});
