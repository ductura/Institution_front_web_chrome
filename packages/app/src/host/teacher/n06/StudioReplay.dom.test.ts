// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { replayEntry } from "../../shared/replay-entry/entry";
import StudioReplay, { replayOptions, studioReturn } from "./StudioReplay";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const workHref = "/aplikacija/nastavnik/rad/d1";
const blocks = [
  { id: "h1", text: "Naslov", level: 1 },
  { id: "p1", text: "Prvi odlomak." },
  { id: "p2:3", text: "Drugi odlomak." },
  { id: "p3", text: " " },
];

it("keeps the replay in the current work, without copying student text into the URL", () => {
  const links = replayOptions(workHref, [...blocks, ...blocks, { id: "../d2", text: "Drugi rad" }]);
  expect(links.full).toBe(workHref + "/reprodukcija?iz=studio");
  expect(links.paragraphs.map(p => p.id)).toEqual(["p1", "p2:3"]);
  const href = links.paragraphs[1]!.href;
  expect(href).toBe(links.full + "&odlomak=p2%3A3");
  const entry = replayEntry(new URL(href, "https://example.test").search, workHref, "teacher");
  expect(studioReturn(new URL(entry.backHref, "https://example.test").search, workHref)).toBe("p2:3");
  expect(studioReturn("?studio=1", workHref)).toBe("");
  expect(studioReturn("?odlomak=p1", workHref)).toBeNull();
  expect(studioReturn("?studio=1&studio=1&odlomak=p1", workHref)).toBeNull();
  expect(studioReturn("?studio=1&odlomak=p1&odlomak=p2", workHref)).toBe("");
});

it("never substitutes a neighbour for a missing paragraph and restores the original tool on cancel", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const back = vi.fn();
  const render = (rows: typeof blocks) => act(async () => root.render(h(StudioReplay, {
    workHref, blocks: rows, initial: "lost", back,
  })));
  try {
    await render(blocks);
    expect(host.querySelectorAll("a")).toHaveLength(1);
    expect(host.querySelector('[role="status"]')).not.toBeNull();
    const select = host.querySelector("select")!;
    expect(select.value).toBe("");
    await act(async () => {
      select.value = "p2:3";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(host.querySelectorAll("a")[1]?.getAttribute("href")).toBe(workHref + "/reprodukcija?iz=studio&odlomak=p2%3A3");
    await render(blocks.filter(p => p.id !== "p2:3"));
    expect(host.querySelectorAll("a")).toHaveLength(1);
    expect(select.value).toBe("");
    await act(async () => host.querySelector("button")!.click());
    expect(back).toHaveBeenCalledOnce();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("pins the whole work and each valid paragraph to the edition displayed in Studio", () => {
  const links = replayOptions(workHref, [...blocks, { id: "../d2", text: "Drugi rad" }], 8);
  expect(links.full).toBe(workHref + "/reprodukcija?iz=studio&predano=8");
  expect(links.paragraphs.map(p => p.href)).toEqual(["p1", "p2%3A3"].map(id =>
    workHref + "/reprodukcija?iz=studio&odlomak=" + id + "&predano=8"));
});
