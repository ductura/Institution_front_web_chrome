// @vitest-environment jsdom
// work.page-shape.get as the sheet's format. Every value is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { formatOfShape, usePageShape } from "./use-page-shape";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SHAPE = {
  font: "Arial", size: 11, spacing: 1.15, margins: { top: 2.5, right: 2, bottom: 3, left: 3.5 },
  numberStart: "intro", numberPosition: "right", romanFront: true,
} as const;

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function Probe({ id, revision, current }: { id: string; revision?: number; current?: () => boolean }) {
  const shape = usePageShape(id, revision, current);
  return shape === null ? "nedostupno" : shape?.font ?? "učitavanje";
}

/** Each request stays open until the test answers it. */
function serve() {
  const open: { url: string; answer: (status: number, body: unknown) => Promise<void> }[] = [];
  vi.stubGlobal("fetch", vi.fn((input: RequestInfo | URL) => new Promise<Response>((resolve) => {
    const url = String(input instanceof Request ? input.url : input);
    open.push({ url, answer: (status, body) => act(async () => {
      resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
      await new Promise((done) => setTimeout(done, 0));
    }) });
  })));
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  return { open, host, show: (props: Parameters<typeof Probe>[0]) => act(async () => root!.render(createElement(Probe, props))) };
}

describe("the page of the export on the sheet", () => {
  it("takes every measure of the answer and marks what the rules do not say", () => {
    expect(formatOfShape(SHAPE)).toMatchObject({ ...SHAPE, known: { margins: true, numbering: true } });
    expect(formatOfShape({ ...SHAPE, numberStart: "body" })).toMatchObject({ numberStart: "all", known: { numbering: false } });
  });

  it("asks for the open version, and the late answer of another one never lands", async () => {
    const { open, host, show } = serve();
    await show({ id: "rad-a", revision: 3 });
    await show({ id: "rad-a", revision: 4 });
    expect(open.map(({ url }) => url.replace(/^https?:\/\/[^/]+/u, ""))).toEqual([
      "/api/v1/works/rad-a/page-shape?versionId=3", "/api/v1/works/rad-a/page-shape?versionId=4",
    ]);
    await open[1]!.answer(200, { page: SHAPE });
    expect(host.textContent).toBe("Arial");
    await open[0]!.answer(200, { page: { ...SHAPE, font: "Demo" } });
    expect(host.textContent).toBe("Arial");
  });

  it.each([[404, { error: "not_found" }], [503, { error: "unavailable" }]])("does not confirm the default page after %i", async (status, body) => {
    const { open, host, show } = serve();
    await show({ id: "rad-a" });
    expect(open[0]!.url).toMatch(/\/page-shape$/u);
    await open[0]!.answer(status, body);
    expect(host.textContent).toBe("nedostupno");
  });

  it("drops the former format even on returning to the same revision", async () => {
    const { open, host, show } = serve();
    await show({ id: "rad-a", revision: 3 });
    await open[0]!.answer(200, { page: SHAPE });
    await show({ id: "rad-a", revision: 4 });
    await show({ id: "rad-a", revision: 3 });
    expect(host.textContent).toBe("učitavanje");
    await open[2]!.answer(200, { page: null });
    expect(host.textContent).not.toBe("Arial");
    expect(host.textContent).not.toBe("nedostupno");
  });

  it("asks for nothing once the session has ended", async () => {
    const { open, show } = serve();
    await show({ id: "rad-a", current: () => false });
    expect(open).toHaveLength(0);
  });
});
