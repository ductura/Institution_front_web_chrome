// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { V3_SOURCE } from "@/client/replay-record/replay-record-v3.fixture";
import { buildRecordV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { SourceHistory, sourceEvents, sessionSources } from "./SourceHistory";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps each receipt on its raw step across citation removal, regrouping and reuse of a source id", async () => {
  const { segments, hashes, head } = await buildRecordV4([
    [s => s.tr.setDocAttribute("sources", [V3_SOURCE])],
    [s => s.tr.insert(1, s.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "4" }))],
    [s => s.tr.delete(1, 2)],
    [s => s.tr.setDocAttribute("sources", [])],
    [s => s.tr.setDocAttribute("sources", [{ ...V3_SOURCE, title: "Drugi ogledni naslov" }])],
  ]);
  const record = await buildReplayPlayer({
    startDocument: V4_START_JCS, segments, head, resumeDocuments: {},
    arrivals: {
      [hashes[0]!]: { receivedAt: "2026-10-20T10:00:00.000Z", late: false },
      [hashes[1]!]: { receivedAt: "2026-10-20T10:08:00.000Z", late: true },
      [hashes[2]!]: { receivedAt: "2026-10-20T10:09:00.000Z", late: true },
      [hashes[3]!]: { receivedAt: "2026-10-20T10:10:00.000Z", late: true },
    },
  }, createBrowserReplayStepsV4());
  if (!record.ok) throw new Error(record.reason);
  const events = sourceEvents(record, i => Math.ceil(i / 2));
  expect(sessionSources(events, [{ first: 1, last: 3 }])).toEqual([new Set([V3_SOURCE.id])]);
  const host = document.createElement("div");
  const root = createRoot(host);
  const onOpen = vi.fn();
  try {
    act(() => root.render(h(SourceHistory, { record, events, onOpen })));
    const details = host.querySelector("details")!;
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    const rows = [...host.querySelectorAll("li")];
    expect(rows).toHaveLength(5);
    for (const [i, minute] of ["12:00", "12:08", "12:09", "12:10"].entries()) {
      expect(rows[i]!.textContent).toContain(V3_SOURCE.title);
      expect(rows[i]!.textContent).toContain("Primitak na poslužitelju: 20. listopada 2026. u " + minute);
    }
    expect(rows[2]!.textContent).toContain("Dio rada na mjestu 1");
    expect(rows[2]!.textContent).toContain("Broj navoda prije promjene 1, poslije 0");
    expect(rows[4]!.textContent).toContain("Drugi ogledni naslov");
    expect(rows[4]!.textContent).toContain("Vrijeme primitka nije dostupno.");
    expect(host.textContent).toContain("nije poznato je li izvor tada provjeren");
    const action = rows[2]!.querySelector("button")!;
    act(() => action.click());
    expect(onOpen).toHaveBeenCalledWith(action, 2);
  } finally { act(() => root.unmount()); }
});
