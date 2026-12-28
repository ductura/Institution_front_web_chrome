// @vitest-environment jsdom
// ED-RAD-POPIS (was B46, B44, B58, B24, D69): the comparison of the Rad tab is one row with the number of changes;
// the row opens the shared comparison dialog. Reads are honest: loading, ready, failed, and "Trenutačno nije dostupno" on a 403.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RevisionActionsHost } from "./ReviewHost";
import { submissionCompareHr } from "../../compare/messages.hr";
import { reviewHostHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const DOC = "doc-demo-1";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ROUND = {
  fromRevision: 1, toRevision: 2, changed: true,
  blocks: [{ kind: "paragraph", text: "Ogledni dodani odlomak.", change: "added" }],
};
const VERSIONS = { versions: [
  { kind: "submission", revision: 2, savedMinute: "2026-12-01T10:00:00.000Z", afterDeadline: false },
  { kind: "submission", revision: 1, savedMinute: "2026-11-28T10:00:00.000Z", afterDeadline: false },
], nextBeforeRevision: null };

describe("comparison row of the Rad tab", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

  const mount = async (route: (url: string) => Response | null, replayHref?: string) => {
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => route(String(input)) ?? json({}, 503));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(RevisionActionsHost, { documentId: DOC, replayHref, role: "student", today: "2026-12-01", port: { send: null, returnForRevision: null } }));
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    return host;
  };
  const row = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(t.compareOpen))!;
  const open = async (route: (url: string) => Response | null, replayHref?: string) => {
    const host = await mount(route, replayHref);
    await act(async () => { row(host).click(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    return document.querySelector("dialog")?.textContent ?? "";
  };
  const url = (u: string, tail: string) => u.includes(`/works/${DOC}/${tail}`);
  const both = (u: string) => url(u, "submitted-round") ? json(ROUND) : url(u, "versions") ? json(VERSIONS) : null;

  it("is one row with an icon, a title, the number of changes and a chevron", async () => {
    const host = await mount(both);
    const button = row(host);
    expect(button.querySelectorAll("svg").length).toBe(2);
    expect(button.querySelector("b")?.textContent).toBe(t.compareOpen);
    expect(button.querySelector("small")?.textContent).toBe("1 izmjena");
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("is a real button a keyboard reaches, and opens the comparison dialog", async () => {
    const host = await mount(both);
    expect(row(host).tagName).toBe("BUTTON");
    expect(row(host).disabled).toBe(false);
    row(host).focus();
    expect(document.activeElement).toBe(row(host));
    await act(async () => { row(host).click(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(document.querySelector("dialog[open]")).not.toBeNull();
  });

  it("shows the versions in the dialog when the read succeeds", async () => {
    const text = await open(both);
    expect(text).toContain(submissionCompareHr.title);
    expect(document.querySelectorAll("dialog select")).toHaveLength(2);
    expect(text).not.toContain(t.waitsForServer);
  });

  it.each([undefined, "/w/reprodukcija?iz=mentor"])("offers at most one replay link, the given one, when fewer than two versions exist (%s)", async (href) => {
    await open((u) => url(u, "versions") ? json({ versions: [], nextBeforeRevision: null }) : null, href);
    const links = [...document.querySelectorAll("dialog a")].filter((a) => a.textContent === "Otvori reprodukciju");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(href ? [href] : []);
  });

  it("says it waits for the server on a 403, not that there are no changes", async () => {
    const host = await mount((u) => (url(u, "submitted-round") || url(u, "versions")) ? json({}, 403) : null);
    expect(row(host).textContent).toContain(t.waitsForServer);
    expect(row(host).textContent).not.toContain("Nema izmjena");
  });

  it("says it is unavailable on a failed read", async () => {
    const host = await mount((u) => (url(u, "submitted-round") || url(u, "versions")) ? json({}, 503) : null);
    expect(row(host).textContent).toContain(t.compareUnavailable);
    expect(row(host).textContent).not.toContain("Nema izmjena");
  });
});
