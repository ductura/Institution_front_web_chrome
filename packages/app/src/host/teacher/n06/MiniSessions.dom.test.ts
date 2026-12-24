// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import MiniSessions from "./MiniSessions";
import { sessionRows } from "./timeline-model";
import { replayEntry } from "../../shared/replay-entry/entry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("renders one four-row group at a time and targets each recorded minute even at the end of 150 sessions", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const items = Array.from({ length: 150 }, (_, i) => ({
    from: new Date(Date.UTC(2026, 0, i + 1, 10)).toISOString(),
    to: new Date(Date.UTC(2026, 0, i + 1, 14)).toISOString(),
  }));
  const rows = sessionRows(items, []);
  const render = (selected: number, data = rows) => act(async () => root.render(h(MiniSessions, {
    rows: data, selected, replayHref: "/rad/reprodukcija", replayOrigin: "summary",
  })));
  try {
    await render(0);
    expect(host.querySelectorAll("canvas")).toHaveLength(4);
    const select = host.querySelector("select")!;
    expect(select.options).toHaveLength(38);
    await act(async () => {
      select.value = "37";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const links = host.querySelectorAll("a");
    expect(links).toHaveLength(3);
    expect(links[1]!.textContent).toContain("4 h 00 min");
    const search = new URL(links[1]!.getAttribute("href")!, "https://example.test").search;
    expect(replayEntry(search, "/rad", "teacher").target).toEqual({ kind: "session", at: items[149]!.from });
    expect(links[2]!.getAttribute("href")).toBe("/rad/reprodukcija?iz=summary&promjena=0");
    await render(88);
    expect(select.value).toBe("22");
    await render(0, rows.slice(0, 1));
    expect(host.querySelector("select")).toBeNull();
    expect(host.querySelectorAll("canvas")).toHaveLength(1);
    await render(0, []);
    expect(host.childElementCount).toBe(0);
  } finally {
    await act(async () => root.unmount());
  }
});

for (const replayOrigin of ["work", "review"] as const) {
  it("restores the selected group and focuses the sixth session on return to " + replayOrigin, async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const previous = location.href;
    const rows = sessionRows(Array.from({ length: 9 }, (_, i) => ({
      from: new Date(Date.UTC(2026, 0, i + 1, 10)).toISOString(),
      to: new Date(Date.UTC(2026, 0, i + 1, 14)).toISOString(),
    })), []);
    try {
      const search = "?sesija=" + encodeURIComponent(rows[5]!.from) + (replayOrigin === "review" ? "&iz=review&kartica=tekst" : "");
      history.replaceState(null, "", replayEntry(search, "/rad", "teacher").backHref);
      await act(async () => root.render(h(MiniSessions, { rows, replayHref: "/rad/reprodukcija", replayOrigin })));
      expect(host.querySelector("select")!.value).toBe("1");
      expect(document.activeElement).toBe(host.querySelectorAll("a")[1]);
    } finally {
      history.replaceState(null, "", previous);
      await act(async () => root.unmount());
      host.remove();
    }
  });
}
