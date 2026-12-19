// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import { TeachingDesk } from "./TeachingDesk";

const router = vi.hoisted(() => ({ prefetch: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

beforeEach(() => { router.prefetch.mockClear(); });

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
    expect(router.prefetch).toHaveBeenCalledWith("/nastavnik/brz-put?zadatak=t1", { kind: "full" });
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  }
});

it("prepares the faculty home immediately on touch, skips duplicates and cancels passing hovers", () => {
  vi.useFakeTimers();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    const home = "/fakultet/erf/nastavnik/moji-kolegiji";
    act(() => root.render(h(TeachingDesk, {
      path: "/nastavnik/kalendar", label: "Kalendar",
      children: h("a", { href: "/aplikacija" + home + "#kolegiji" }, h("span", null, "Kolegiji")),
    })));
    const link = host.querySelector("a")!;
    const icon = link.querySelector("span")!;
    const fire = (type: string) => icon.dispatchEvent(new Event(type, { bubbles: true }));
    fire("pointerover");
    fire("pointerout");
    vi.advanceTimersByTime(100);
    expect(router.prefetch).not.toHaveBeenCalled();
    fire("touchstart");
    expect(router.prefetch).toHaveBeenCalledWith(home, { kind: "full" });
    link.focus();
    fire("pointerover");
    vi.advanceTimersByTime(1100);
    expect(router.prefetch).toHaveBeenCalledTimes(1);
    fire("pointerover");
    vi.advanceTimersByTime(40);
    fire("pointerover");
    vi.advanceTimersByTime(20);
    expect(router.prefetch).toHaveBeenCalledTimes(2);
    link.setAttribute("href", "/aplikacija/nastavnik/kalendar");
    fire("pointerover");
  } finally {
    act(() => root.unmount());
    vi.advanceTimersByTime(100);
    host.remove();
    vi.useRealTimers();
  }
  expect(router.prefetch).toHaveBeenCalledTimes(2);
});
