// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { TeachingDesk } from "./TeachingDesk";

const router = vi.hoisted(() => ({ prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

it("warms a focused teacher destination with its task, without crossing into the editor or another role", () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    act(() => root.render(h(TeachingDesk, {
      path: "/nastavnik/moji-kolegiji", label: "Moji kolegiji",
      children: ["nastavnik/brz-put?zadatak=t1", "nastavnik/rad/1", "student/kalendar"].map(path =>
        h("a", { key: path, href: "/aplikacija/" + path }, path)),
    })));
    for (const link of host.querySelectorAll("a")) {
      link.focus();
      vi.advanceTimersByTime(100);
    }
    expect(router.prefetch).toHaveBeenCalledTimes(1);
    expect(router.prefetch).toHaveBeenCalledWith("/nastavnik/brz-put?zadatak=t1");
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  }
});
