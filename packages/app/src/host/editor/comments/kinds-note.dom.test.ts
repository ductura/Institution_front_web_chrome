// @vitest-environment jsdom
// ED-CIJELI D43: the route names the kind of a comment; for records without one, choosing a kind filter says so instead of showing an empty list.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommentsHost } from "./CommentsHost";
import { commentsHr as t } from "./messages.hr";
import { ORIGIN, fakeRoute } from "./fake-route.test";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

describe("kind filter without server kinds (ED-CIJELI D43)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; localStorage.clear(); vi.unstubAllGlobals(); });

  it("shows the honest note once a kind is chosen", async () => {
    // A visit before the mentor's last thread makes one comment new, which is what shows the filters.
    localStorage.setItem("ductura.comments.seen.doc-demo-1", String(Date.parse("2026-11-20T10:07:00.000Z")));
    await open(fakeRoute({ noKinds: true }));
    expect(host.textContent).not.toContain(t.kindsNote);
    await chooseMust();
    expect(host.textContent).toContain(t.kindsNote);
  });

  it("with kinds from the route the filter works and says nothing about a missing kind", async () => {
    await open(fakeRoute());
    await chooseMust();
    expect(host.textContent).not.toContain(t.kindsNote);
    expect(host.textContent).toContain("Tvrdnja traži izvor.");
    expect(host.textContent).not.toContain("Jasan uvod.");
  });

  it("D49: the general comment button opens a dialog with no quote and publishes with anchor null", async () => {
    const route = fakeRoute();
    await open(route);
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === t.generalTitle) as HTMLButtonElement | undefined;
    expect(button).toBeDefined();
    await act(async () => { button?.click(); });
    expect(host.textContent).toContain(t.generalHint);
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
  const open = async (route: ReturnType<typeof fakeRoute>) => {
    localStorage.setItem("ductura.comments.seen.doc-demo-1", String(Date.parse("2026-11-20T10:07:00.000Z")));
    vi.stubGlobal("location", { origin: ORIGIN, href: `${ORIGIN}/student/radni-prostor/x` });
    vi.stubGlobal("fetch", route.fetchImpl as typeof fetch);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(CommentsHost, { editor: null, documentId: "doc-demo-1", session: null, submitted: false })); });
  };
  const chooseMust = async () => {
    const chip = [...host.querySelectorAll("button")].find((b) => b.textContent === t.kinds.must) as HTMLButtonElement | undefined;
    expect(chip).toBeDefined();
    await act(async () => { chip?.click(); });
  };
});
