// @vitest-environment jsdom
// ED-CIJELI D43: the route names the kind of a comment; for records without one, choosing a kind filter says so instead of showing an empty list.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommentsHost } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { ORIGIN, fakeRoute } from "./fake-route.test";
import { moreSelect, openMore, pickMore, pressMore } from "./more-window.test-utils";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("kind filter without server kinds (ED-CIJELI D43)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; localStorage.clear(); vi.unstubAllGlobals(); });

  const countHint = () => {
    const id = moreSelect(t.moreWindow.kind)?.getAttribute("aria-describedby");
    return id ? document.getElementById(id)?.textContent : null;
  };

  it.each([
    [1, "otvoren obvezni komentar"], [3, "otvorena obvezna komentara"], [5, "otvorenih obveznih komentara"],
    [11, "otvorenih obveznih komentara"], [14, "otvorenih obveznih komentara"], [21, "otvoren obvezni komentar"],
  ] as const)("uses Croatian agreement for %i", (n, words) => {
    expect(t.filters.requiredOpen(n)).toBe(`${n} ${words} u cijelom radu.`);
  });

  it("counts open general and anchored threads once, regardless of the active filter", async () => {
    const route = fakeRoute();
    const fetchImpl = route.fetchImpl;
    route.fetchImpl = async (url, init) => {
      const response = await fetchImpl(url, init);
      if (!String(url).endsWith("/list")) return response;
      const { comments } = await response.json();
      Object.assign(comments[2], { kind: "must", mandatory: true, state: "open" });
      return Response.json({ comments });
    };
    await open(route);
    await openMore();
    expect(countHint()).toBe("2 otvorena obvezna komentara u cijelom radu.");
    await pickMore(t.moreWindow.kind, "q");
    expect(countHint()).toBe(t.filters.requiredOpen(2));
  });

  it("keeps the type filter for a short list without new comments and excludes resolved threads", async () => {
    await open(fakeRoute({ resolvedMust: true }), "2026-12-01T08:00:00Z");
    await openMore();
    expect(countHint()).toBe("0 otvorenih obveznih komentara u cijelom radu.");
  });

  it("shows the honest note once a kind is chosen", async () => {
    // A visit before the mentor's last thread makes one comment new, which is what shows the filters.
    localStorage.setItem("ductura.comments.seen.doc-demo-1", String(Date.parse("2026-11-20T10:07:00.000Z")));
    await open(fakeRoute({ noKinds: true }));
    expect(host.textContent).not.toContain(t.kindsNote);
    await chooseMust();
    expect(host.textContent).toContain(t.kindsNote);
    expect(countHint()).toBeNull();
  });

  it("with kinds from the route the filter works and says nothing about a missing kind", async () => {
    await open(fakeRoute());
    await chooseMust();
    expect(host.textContent).not.toContain(t.kindsNote);
    expect(host.textContent).toContain("Tvrdnja traži izvor.");
    expect(countHint()).toBe(t.filters.requiredOpen(1));
    expect(host.textContent).not.toContain("Jasan uvod.");
  });

  it("D49: the general comment button opens a dialog with no quote and publishes with anchor null", async () => {
    const route = fakeRoute();
    await open(route);
    await pressMore(t.generalTitle);
    expect(host.querySelector("dialog")?.textContent).toContain(t.generalHint);
    const field = host.querySelector("dialog textarea") as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Cjelina je dobra.");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const publish = [...host.querySelectorAll("dialog button")].find((b) => b.textContent === t.publish) as HTMLButtonElement;
    await act(async () => { publish.click(); });
    expect(route.calls.find((c) => c.action === "create")?.body).toMatchObject({ body: "Cjelina je dobra.", anchor: null });
  });

  let host: HTMLDivElement;
  const open = async (route: ReturnType<typeof fakeRoute>, seen = "2026-11-20T10:07:00.000Z") => {
    localStorage.setItem("ductura.comments.seen.doc-demo-1", String(Date.parse(seen)));
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", route.fetchImpl as typeof fetch);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: null, documentId: "doc-demo-1", session: null, submitted: false })); });
  };
  const chooseMust = async () => {
    await pickMore(t.moreWindow.kind, "must");
  };
});
