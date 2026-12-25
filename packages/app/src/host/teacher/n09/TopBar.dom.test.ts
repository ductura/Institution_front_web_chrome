// @vitest-environment jsdom
// The top bar of the replay window (REP-1): the four tools are real buttons with their own names and call only what they are given.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { n09Messages as m } from "./messages.hr";
import { TopBar } from "./TopBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function mount(props: Partial<Parameters<typeof TopBar>[0]> = {}): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(TopBar, { closeRef: null, onClose: () => undefined, ...props })));
  return host;
}

describe("replay top bar", () => {
  it("has the title, the four tools and the way out, and no group role", () => {
    const host = mount();
    expect(host.querySelector("h2")!.textContent).toBe(m.barTitle);
    for (const name of [m.barCompareLabel, m.barSearch, m.barTextOnly, m.barLook]) expect(host.querySelector(`button[aria-label="${name}"]`)).not.toBeNull();
    expect([...host.querySelectorAll("button")].some((b) => b.textContent === m.popClose)).toBe(true);
    expect(host.querySelector("[role=group]")).toBeNull();
    expect(host.textContent).not.toContain("·");
  });

  it("names the way out by the page the replay was opened from: a link when it goes there, else a button that closes", () => {
    const onClose = vi.fn();
    const link = mount({ exit: { label: m.back.comment, href: "/student/rad/x?komentar=k#odlomak" }, onClose }).querySelector<HTMLAnchorElement>("nav a")!;
    expect([link.textContent, link.getAttribute("aria-label"), link.getAttribute("href")]).toEqual([m.back.comment, m.back.comment, "/student/rad/x?komentar=k#odlomak"]);
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const host = mount({ exit: { label: m.back.submitted }, onClose });
    expect(host.querySelector("nav a")).toBeNull();
    const button = [...host.querySelectorAll("button")].at(-1)!;
    expect(button.textContent).toBe(m.back.submitted);
    act(() => button.click());
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows the words of the work as words, also when they look like markup", () => {
    const work = `<img src=x onerror="alert(1)"> "Ogledni" 'rad'`;
    const host = mount({ work, exit: { label: work } });
    expect(host.querySelector("[data-work]")!.textContent).toBe(work);
    expect(host.querySelector("img, script")).toBeNull();
    expect([...host.querySelectorAll("button")].at(-1)!.getAttribute("aria-label")).toBe(work);
  });

  it("names the work under the title only when the page has read it", () => {
    const host = mount({ work: "Ana Horvat, Seminarski rad" });
    expect(host.querySelector("h2 + p")!.textContent).toBe("Ana Horvat, Seminarski rad");
    act(() => root!.unmount());
    document.body.innerHTML = "";
    expect(mount({ work: null }).querySelector("h2 + p")).toBeNull();
  });

  it("calls the callbacks it is given and tolerates their absence", () => {
    const onSearch = vi.fn();
    const onTextOnly = vi.fn();
    const host = mount({ onSearch, onTextOnly, textOnly: true });
    const click = (name: string) => act(() => { host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!.click(); });
    // "Samo tekst" keeps its name while it is on: the pressed state says so, and the same button is the way back.
    click(m.barSearch); click(m.barTextOnly); click(m.barLook);
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onTextOnly).toHaveBeenCalledTimes(1);
    expect(host.querySelector(`button[aria-label="${m.barTextOnly}"]`)!.getAttribute("aria-pressed")).toBe("true");
    act(() => root!.unmount());
    document.body.innerHTML = "";
    expect(mount({ textOnly: false }).querySelector(`button[aria-label="${m.barTextOnly}"]`)!.getAttribute("aria-pressed")).toBe("false");
  });
});
