// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useIdlePrefetch } from "./useIdlePrefetch";

const prefetch = vi.fn();
const router = { prefetch };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let idle: (() => void)[];
beforeEach(() => {
  idle = [];
  prefetch.mockReset();
  vi.stubGlobal("requestIdleCallback", (run: () => void) => idle.push(run));
  vi.stubGlobal("cancelIdleCallback", (id: number) => { idle[id - 1] = () => undefined; });
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "connection");
});

function Probe({ href }: { href: string | undefined }) {
  useIdlePrefetch(href);
  return null;
}
const show = (href: string | undefined) => act(() => root.render(h(Probe, { href })));
const rest = () => idle.splice(0).forEach(run => run());

it("prepares the next work only once the browser is idle", () => {
  show("/aplikacija/nastavnik/brz-put?zadatak=a&student=s");
  expect(prefetch).not.toHaveBeenCalled();
  rest();
  expect(prefetch).toHaveBeenCalledExactlyOnceWith("/nastavnik/brz-put?zadatak=a&student=s", { kind: "full" });
});

it("prepares nothing without a next work or after leaving the list", () => {
  show(undefined);
  expect(idle).toHaveLength(0);
  show("/aplikacija/nastavnik/brz-put?zadatak=a");
  show(undefined);
  rest();
  expect(prefetch).not.toHaveBeenCalled();
});

it.each([{ saveData: true, effectiveType: "4g" }, { effectiveType: "3g" }, { effectiveType: "slow-2g" }])(
  "adds no request on a spared link %o", link => {
    Object.defineProperty(navigator, "connection", { value: link, configurable: true });
    show("/aplikacija/nastavnik/brz-put?zadatak=a");
    rest();
    expect(prefetch).not.toHaveBeenCalled();
  });
